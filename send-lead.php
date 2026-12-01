<?php
/**
 * Lead endpoint: receives the site's lead forms (POST, form-encoded) and
 * emails the lead through Resend.
 *
 * The Resend API key is NOT in this file (the repo is deployed as-is).
 * It is read from resend-config.php, looked up in this order:
 *   1. one folder ABOVE the site root (recommended: not reachable from the web
 *      and not overwritten when the site is redeployed)
 *   2. the site root, next to this file (fallback; PHP files are executed,
 *      not downloaded, so the key still isn't exposed)
 */

declare(strict_types=1);
date_default_timezone_set('Africa/Cairo');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

const SITE_HOSTS     = ['globalmarketingrealestate.com', 'www.globalmarketingrealestate.com'];
const DEFAULT_TO     = ['muha.abdo@gmail.com'];
const DEFAULT_FROM   = 'Global Marketing Real Estate <leads@leads.mohabdo.com>';
const RATE_LIMIT     = 6;    // max submissions ...
const RATE_WINDOW    = 600;  // ... per IP per 10 minutes

function respond(int $code, array $body): void {
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'error' => 'method_not_allowed']);
}

/* Only accept posts coming from the site itself. */
$origin = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');
$originHost = strtolower((string) parse_url($origin, PHP_URL_HOST));
if ($originHost !== '' && !in_array($originHost, SITE_HOSTS, true)) {
    respond(403, ['ok' => false, 'error' => 'forbidden']);
}

/* ---------- config ---------- */
$config = null;
foreach ([dirname(__DIR__) . '/resend-config.php', __DIR__ . '/resend-config.php'] as $path) {
    if (is_readable($path)) { $config = require $path; break; }
}
$apiKey = is_array($config) ? trim((string) ($config['api_key'] ?? '')) : '';
if ($apiKey === '' || strpos($apiKey, 're_') !== 0) {
    error_log('send-lead: resend-config.php missing or api_key not set');
    respond(500, ['ok' => false, 'error' => 'not_configured']);
}
$to   = !empty($config['to']) ? (array) $config['to'] : DEFAULT_TO;
$from = !empty($config['from']) ? (string) $config['from'] : DEFAULT_FROM;
$bcc  = !empty($config['bcc']) ? (array) $config['bcc'] : [];

/* ---------- simple per-IP rate limit ---------- */
$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$rlFile = sys_get_temp_dir() . '/mkz_lead_' . md5($ip);
$now = time();
$hits = [];
if (is_readable($rlFile)) {
    $hits = array_filter(array_map('intval', explode(',', (string) file_get_contents($rlFile))),
        static fn ($t) => $t > $now - RATE_WINDOW);
}
if (count($hits) >= RATE_LIMIT) {
    respond(429, ['ok' => false, 'error' => 'too_many_requests']);
}
$hits[] = $now;
@file_put_contents($rlFile, implode(',', $hits), LOCK_EX);

/* ---------- input ---------- */
function field(string $key, int $max = 200): string {
    $v = trim((string) ($_POST[$key] ?? ''));
    $v = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v) ?? '';
    return mb_substr($v, 0, $max);
}

$lead = [
    'name'        => field('name', 120),
    'phone'       => preg_replace('/[\s\-()]/', '', field('phone', 30)) ?? '',
    'project'     => field('project', 80),
    'unitType'    => field('unitType', 120),
    'downPayment' => field('downPayment', 40),
    'installment' => field('installment', 40),
    'formType'    => field('formType', 80),
    'pageUrl'     => field('pageUrl', 500),
    'gclid'       => field('gclid', 300),
    'utmSource'   => field('utmSource'),
    'utmMedium'   => field('utmMedium'),
    'utmCampaign' => field('utmCampaign'),
    'utmTerm'     => field('utmTerm'),
    'utmContent'  => field('utmContent'),
];

if ($lead['name'] === '' || !preg_match('/^\+?\d{8,15}$/', $lead['phone'])) {
    respond(422, ['ok' => false, 'error' => 'invalid_input']);
}

/* ---------- helpers ---------- */
function e(string $s): string { return htmlspecialchars($s, ENT_QUOTES | ENT_HTML5, 'UTF-8'); }

/** Digits for wa.me: 0020… / +20… / 01xxxxxxxxx (Egyptian local) -> 20… */
function intlDigits(string $phone): string {
    $d = preg_replace('/\D/', '', $phone) ?? '';
    if (strpos($d, '00') === 0) $d = substr($d, 2);
    elseif ($phone[0] !== '+' && strlen($d) === 11 && $d[0] === '0') $d = '20' . substr($d, 1);
    elseif ($phone[0] !== '+' && strlen($d) === 10 && $d[0] === '1') $d = '20' . $d;
    return $d;
}

function money(string $v): string {
    $d = preg_replace('/\D/', '', $v) ?? '';
    return $d === '' ? $v : number_format((float) $d) . ' ج.م';
}

$sources = [
    'hero' => 'زرار الهيرو', 'unit_card' => 'كارت وحدة', 'lead_form' => 'زرار الأسعار',
    'calculator' => 'حاسبة خطة السداد', 'floating' => 'الزرار العائم', 'project_card' => 'كارت مشروع',
    'privacy' => 'صفحة سياسة الخصوصية', 'scroll_popup' => 'بوب أب السكرول', 'inline_form' => 'فورم الميزانية',
];
$formKey = $lead['formType'];
$pageKey = '';
if (($pos = strrpos($formKey, '_')) !== false) {
    $pageKey = substr($formKey, $pos + 1);
    $formKey = substr($formKey, 0, $pos);
}
$sourceLabel = $sources[$formKey] ?? ($lead['formType'] ?: '—');
$isEnglish = strpos($lead['pageUrl'], '/en/') !== false;
$fromAds = $lead['gclid'] !== '' || stripos($lead['utmSource'], 'google') !== false;

$waDigits = intlDigits($lead['phone']);
$telHref  = 'tel:+' . $waDigits;
$waHref   = 'https://wa.me/' . $waDigits;
$project  = $lead['project'] !== '' ? $lead['project'] : 'بدون مشروع محدد';
$when     = date('Y-m-d — h:i A');

/* ---------- email ---------- */
$rows = [
    ['المشروع', e($project)],
    ['نوع الوحدة', e($lead['unitType'])],
    ['المقدم المتاح', e(money($lead['downPayment']))],
    ['القسط الشهري', e(money($lead['installment']))],
    ['جه من', e($sourceLabel)],
    ['الصفحة', $lead['pageUrl'] !== ''
        ? '<a href="' . e($lead['pageUrl']) . '" style="color:#21275b;text-decoration:underline;word-break:break-all">' . e($pageKey ?: $lead['pageUrl']) . '</a>' . ($isEnglish ? ' <span style="color:#6b7085">(English)</span>' : '')
        : ''],
    ['وقت التسجيل', e($when)],
];
$tracking = [
    ['gclid', $lead['gclid']], ['utm_source', $lead['utmSource']], ['utm_medium', $lead['utmMedium']],
    ['utm_campaign', $lead['utmCampaign']], ['utm_term', $lead['utmTerm']], ['utm_content', $lead['utmContent']],
];

$rowHtml = '';
foreach ($rows as [$label, $value]) {
    if ($value === '' || $value === e('')) continue;
    $rowHtml .= '<tr>'
        . '<td style="padding:11px 0;border-bottom:1px solid #eceef4;color:#6b7085;font-size:14px;width:120px;vertical-align:top">' . $label . '</td>'
        . '<td style="padding:11px 0;border-bottom:1px solid #eceef4;color:#21275b;font-size:15px;font-weight:700">' . $value . '</td>'
        . '</tr>';
}

$trackHtml = '';
foreach ($tracking as [$label, $value]) {
    if ($value === '') continue;
    $trackHtml .= '<tr><td dir="ltr" style="padding:5px 0;color:#6b7085;font-size:12px;font-family:monospace;width:110px;text-align:left">' . $label
        . '</td><td dir="ltr" style="padding:5px 0;color:#21275b;font-size:12px;font-family:monospace;word-break:break-all;text-align:left">' . e($value) . '</td></tr>';
}

$badge = $fromAds
    ? '<span style="display:inline-block;background:#e8f5ec;color:#1a7f43;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px">من إعلانات جوجل</span>'
    : '<span style="display:inline-block;background:#f1f2f7;color:#6b7085;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px">زيارة مباشرة / أخرى</span>';

$html = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ليد جديد</title></head>'
. '<body style="margin:0;padding:0;background:#f4f5f9">'
. '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f9;padding:24px 12px"><tr><td align="center">'
. '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="rtl" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;font-family:Tahoma,\'Segoe UI\',Arial,sans-serif;text-align:right">'
  // header
. '<tr><td style="background:#21275b;padding:22px 26px">'
.   '<div style="color:#E54B41;font-size:12px;font-weight:700;letter-spacing:.5px">GLOBAL MARKETING REAL ESTATE</div>'
.   '<div style="color:#ffffff;font-size:22px;font-weight:700;margin-top:6px">ليد جديد — ' . e($project) . '</div>'
. '</td></tr>'
  // contact block
. '<tr><td style="padding:26px 26px 8px">'
.   '<div style="margin-bottom:10px">' . $badge . '</div>'
.   '<div style="color:#6b7085;font-size:13px">الاسم</div>'
.   '<div style="color:#21275b;font-size:22px;font-weight:700;margin:2px 0 14px">' . e($lead['name']) . '</div>'
.   '<div style="color:#6b7085;font-size:13px">رقم الموبايل</div>'
.   '<div dir="ltr" style="color:#21275b;font-size:22px;font-weight:700;margin:2px 0 18px;text-align:right">' . e($lead['phone']) . '</div>'
.   '<table role="presentation" cellpadding="0" cellspacing="0"><tr>'
.     '<td style="padding-left:10px"><a href="' . e($telHref) . '" style="display:inline-block;background:#E54B41;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 26px;border-radius:12px">اتصل بيه</a></td>'
.     '<td><a href="' . e($waHref) . '" style="display:inline-block;background:#1FAF54;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 26px;border-radius:12px">واتساب</a></td>'
.   '</tr></table>'
. '</td></tr>'
  // details
. '<tr><td style="padding:18px 26px 6px"><div style="color:#21275b;font-size:16px;font-weight:700;margin-bottom:4px">تفاصيل الطلب</div>'
.   '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' . $rowHtml . '</table>'
. '</td></tr>'
  // tracking
. ($trackHtml !== '' ? '<tr><td style="padding:16px 26px 4px"><div style="background:#f7f8fb;border-radius:12px;padding:12px 16px">'
.   '<div style="color:#6b7085;font-size:12px;font-weight:700;margin-bottom:6px">بيانات التتبع</div>'
.   '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' . $trackHtml . '</table></div></td></tr>' : '')
  // footer
. '<tr><td style="padding:20px 26px 24px;color:#9aa0b4;font-size:11.5px;line-height:1.7">الإيميل ده اتبعت أوتوماتيك من فورم globalmarketingrealestate.com</td></tr>'
. '</table></td></tr></table></body></html>';

$text = "ليد جديد — {$project}\n\n"
    . "الاسم: {$lead['name']}\n"
    . "الموبايل: {$lead['phone']}\n"
    . ($lead['unitType'] !== '' ? "نوع الوحدة: {$lead['unitType']}\n" : '')
    . ($lead['downPayment'] !== '' ? 'المقدم المتاح: ' . money($lead['downPayment']) . "\n" : '')
    . ($lead['installment'] !== '' ? 'القسط الشهري: ' . money($lead['installment']) . "\n" : '')
    . "جه من: {$sourceLabel}\n"
    . "الصفحة: {$lead['pageUrl']}\n"
    . "الوقت: {$when}\n"
    . ($lead['gclid'] !== '' ? "gclid: {$lead['gclid']}\n" : '')
    . ($lead['utmCampaign'] !== '' ? "utm_campaign: {$lead['utmCampaign']}\n" : '');

$payload = [
    'from'    => $from,
    'to'      => array_values($to),
    'subject' => 'ليد جديد — ' . $project . ' — ' . $lead['name'],
    'html'    => $html,
    'text'    => $text,
    'tags'    => [['name' => 'site', 'value' => 'globalmarketingrealestate']],
];
if ($bcc) $payload['bcc'] = array_values($bcc);

/* ---------- send ---------- */
$body = json_encode($payload, JSON_UNESCAPED_UNICODE);
$headers = ['Authorization: Bearer ' . $apiKey, 'Content-Type: application/json'];

if (function_exists('curl_init')) {
    $ch = curl_init('https://api.resend.com/emails');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
    ]);
    $resp = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
} else {
    $ctx = stream_context_create(['http' => [
        'method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $body,
        'timeout' => 15, 'ignore_errors' => true,
    ]]);
    $resp = @file_get_contents('https://api.resend.com/emails', false, $ctx);
    $status = 0;
    foreach ($http_response_header ?? [] as $h) {
        if (preg_match('#^HTTP/\S+\s+(\d{3})#', $h, $m)) $status = (int) $m[1];
    }
    $err = $resp === false ? 'request failed' : '';
}

if ($status >= 200 && $status < 300) {
    respond(200, ['ok' => true]);
}
error_log('send-lead: Resend error ' . $status . ' ' . $err . ' ' . substr((string) $resp, 0, 500));
respond(502, ['ok' => false, 'error' => 'send_failed']);
