<?php
// Local preview with the same clean URLs as production (.htaccess).
// Run from the site folder:
//   C:\xampp\php\php.exe -S 127.0.0.1:5500 tools/dev-router.php
// .htaccess blocks this folder on the live server.

$root = dirname(__DIR__);
$uri = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/');
$qs = isset($_SERVER['QUERY_STRING']) && $_SERVER['QUERY_STRING'] !== '' ? '?' . $_SERVER['QUERY_STRING'] : '';

function redirect(string $to, string $qs): bool {
  header('Location: ' . $to . $qs, true, 301);
  return true;
}
function page(string $file, int $status = 200): bool {
  http_response_code($status);
  header('Content-Type: text/html; charset=UTF-8');
  readfile($file);
  return true;
}

// Hidden / private files
if (preg_match('~(^|/)\.(?!well-known/)|^/(tools/|README\.md$|package-lock\.json$)~', $uri)) {
  return page("$root/404.html", 404);
}

// Old and template URLs
$legacy = [
  '~^/(?:index|index-2)(?:\.html)?$~i' => '/',
  '~^/(?:program|program-details|programs|price-list)(?:\.html)?$~i' => '/play-zones',
  '~^/(?:team|team-details|news|news-details)(?:\.html)?$~i' => '/about',
  '~^/faqs(?:\.html)?$~i' => '/faq',
  '~^/contact-us(?:\.html)?$~i' => '/contact',
  '~^/(?:book|booking)(?:\.html)?$~i' => '/book-now',
  '~^/(?:birthday|parties|party)(?:\.html)?$~i' => '/birthday-parties',
];
foreach ($legacy as $re => $to) if (preg_match($re, $uri)) return redirect($to, $qs);

// /page.html → /page
if (preg_match('~^/([a-z0-9-]+)\.html$~i', $uri, $m)) return redirect('/' . $m[1], $qs);

// /about/ → /about
if ($uri !== '/' && str_ends_with($uri, '/') && !is_dir($root . $uri)) return redirect(rtrim($uri, '/'), $qs);

if ($uri === '/') return page("$root/index.html");

// Static files (assets, robots.txt, sitemap.xml …)
if (is_file($root . $uri)) {
  $types = ['txt' => 'text/plain; charset=UTF-8', 'xml' => 'application/xml; charset=UTF-8', 'webmanifest' => 'application/manifest+json'];
  $ext = strtolower(pathinfo($uri, PATHINFO_EXTENSION));
  if (isset($types[$ext])) { header('Content-Type: ' . $types[$ext]); readfile($root . $uri); return true; }
  return false; // let the built-in server send it
}

// /page → page.html
if (preg_match('~^/([a-z0-9-]+)$~i', $uri, $m) && is_file("$root/{$m[1]}.html")) return page("$root/{$m[1]}.html");

return page("$root/404.html", 404);
