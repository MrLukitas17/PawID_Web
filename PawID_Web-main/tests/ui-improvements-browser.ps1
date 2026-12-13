param([int]$Width=1280)
$ErrorActionPreference='Stop'
$projectRoot=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$artifacts=Join-Path $PSScriptRoot 'browser-artifacts'
New-Item -ItemType Directory -Force -Path $artifacts | Out-Null
$encoding=New-Object Text.UTF8Encoding($false)
function Asset-Data([string]$assetPath){
  $mime=switch([IO.Path]::GetExtension($assetPath)){'.jpg'{'image/jpeg'} '.png'{'image/png'} '.webp'{'image/webp'} '.svg'{'image/svg+xml'} '.woff2'{'font/woff2'} default{'application/octet-stream'}}
  return 'data:'+$mime+';base64,'+[Convert]::ToBase64String([IO.File]::ReadAllBytes($assetPath))
}
function Read-Preview([string]$relative){
  $content=[IO.File]::ReadAllText((Join-Path $projectRoot $relative))
  $content=[regex]::Replace($content,'<link rel="stylesheet" href="([^"?]+)[^"]*"[^>]*>',{
    param($match)
    $cssPath=Join-Path $projectRoot $match.Groups[1].Value.TrimStart('/')
    $css=[IO.File]::ReadAllText($cssPath)
    $css=[regex]::Replace($css,'url\([''"]?([^''")]+)[''"]?\)',{
      param($asset)
      $url=$asset.Groups[1].Value
      if($url.StartsWith('data:') -or $url.StartsWith('https:') -or $url.StartsWith('#')){return $asset.Value}
      $assetPath=if($url.StartsWith('/')){Join-Path $projectRoot $url.TrimStart('/')}else{Join-Path (Split-Path $cssPath) $url}
      if(!(Test-Path -LiteralPath $assetPath)){return $asset.Value}
      return 'url("'+(Asset-Data $assetPath)+'")'
    })
    return '<style>'+$css+'</style>'
  })
  $content=[regex]::Replace($content,'src="(/img/[^"?]+)"',{param($match)'src="'+(Asset-Data (Join-Path $projectRoot $match.Groups[1].Value.TrimStart('/'))) +'"'})
  return $content
}
$info=Read-Preview 'templates/conocer-mas.html'
[IO.File]::WriteAllText((Join-Path $artifacts ('info-'+$Width+'.html')),$info,$encoding)
$html=Read-Preview 'templates/index.html'
$mock=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'browser-mocks.js'))+[Environment]::NewLine+[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'ui-improvements-mocks.js'))
$pawArticleSeed=[IO.File]::ReadAllText((Join-Path $projectRoot 'tests/fixtures/articulos-inicio.json'))
$mock += [Environment]::NewLine + [IO.File]::ReadAllText((Join-Path $projectRoot 'tests/articulos-mocks.js')).Replace('/*fixture*/[]',$pawArticleSeed)
$html=[regex]::Replace($html,'<script src="([^"]+)"[^>]*></script>',{
  param($match)
  $src=$match.Groups[1].Value
  if($src.Contains('@supabase/')){return '<script>'+$mock+'</script>'}
  if($src.StartsWith('https://')){return ''}
  return '<script>'+[IO.File]::ReadAllText((Join-Path $projectRoot $src.Split('?')[0].TrimStart('/')))+'</script>'
})
$checks=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'ui-improvements-browser.js'))
$html=$html.Replace('</body>','<script>window.pawInfoPreviewPath="info-'+$Width+'.html";</script><script>'+$checks+'</script></body>')
[IO.File]::WriteAllText((Join-Path $artifacts ('ui-content-'+$Width+'.html')),$html,$encoding)
$wrapper='<!doctype html><html><body style="margin:0"><iframe id="app" style="border:0;display:block;width:'+$Width+'px;height:1000px" src="ui-content-'+$Width+'.html"></iframe><pre id="browser-check-results" hidden></pre><script>addEventListener("message",e=>{if(e.source===document.getElementById("app").contentWindow&&e.data.pawidBrowserReport)document.getElementById("browser-check-results").textContent=e.data.pawidBrowserReport;});</script></body></html>'
$target=Join-Path $artifacts ('ui-review-'+$Width+'.html')
[IO.File]::WriteAllText($target,$wrapper,$encoding)
$profile=Join-Path ([IO.Path]::GetTempPath()) ('pawid-ui-'+$Width+'-'+[guid]::NewGuid().ToString('N'))
$stdout=Join-Path $artifacts ('ui-dom-'+$Width+'.txt')
$stderr=Join-Path $artifacts ('ui-chrome-'+$Width+'.log')
$screenshot=Join-Path $artifacts ('ui-review-'+$Width+'.png')
$arguments=@('--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--hide-scrollbars','--allow-file-access-from-files','--virtual-time-budget=15000',('--window-size='+$Width+',1000'),('--user-data-dir="'+$profile+'"'),'--dump-dom',('--screenshot="'+$screenshot+'"'),([Uri]$target).AbsoluteUri)
$process=Start-Process -FilePath 'C:/Program Files/Google/Chrome/Application/chrome.exe' -ArgumentList $arguments -WindowStyle Hidden -PassThru -Wait -RedirectStandardOutput $stdout -RedirectStandardError $stderr
$dump=[IO.File]::ReadAllText($stdout)
$match=[regex]::Match($dump,'<pre id="browser-check-results"[^>]*>(.*?)</pre>')
if(!$match.Success){throw ('Chrome no devolvió el resultado: '+$stderr)}
$result=[Net.WebUtility]::HtmlDecode($match.Groups[1].Value)
Write-Output $result
if(!($result|ConvertFrom-Json).ok){exit 1}
