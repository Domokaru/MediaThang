#Requires -Version 5.1
# Keep Continue so Windows PowerShell 5.1 does not abort when git writes
# normal progress/hints/warnings to stderr. We check $LASTEXITCODE explicitly.
$ErrorActionPreference = "Continue"
if (Get-Variable -Name PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
  $PSNativeCommandUseErrorActionPreference = $false
}

$RepoUrl = "https://github.com/Domokaru/MediaThang.git"
$RepoWeb = "https://github.com/Domokaru/MediaThang"
$ProjectRoot = Split-Path -Parent $PSScriptRoot

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  MediaThang -> Overwrite Existing GitHub Repository" -ForegroundColor Cyan
Write-Host "  Target: $RepoWeb" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

function Pause-And-Exit([int]$Code) {
  Write-Host ""
  Read-Host "Press Enter to close this window" | Out-Null
  exit $Code
}

if (-not (Test-Path (Join-Path $ProjectRoot "package.json"))) {
  Write-Host "[ERROR] Could not find package.json in: $ProjectRoot" -ForegroundColor Red
  Write-Host "Make sure you extracted the full MediaThang ZIP before running this tool." -ForegroundColor Yellow
  Pause-And-Exit 1
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "[ERROR] Git is not installed on this computer." -ForegroundColor Red
  Write-Host "Download and install Git for Windows here:" -ForegroundColor Yellow
  Write-Host "  https://git-scm.com/download/win" -ForegroundColor White
  Write-Host "After installing, double-click push-to-github-windows.bat again." -ForegroundColor Yellow
  Pause-And-Exit 1
}

Set-Location $ProjectRoot
Write-Host "Project folder: $ProjectRoot" -ForegroundColor Gray

# Detect the remote's existing default branch (main vs master)
$TargetBranch = "main"
$symref = & git ls-remote --symref $RepoUrl HEAD 2>$null
if ($LASTEXITCODE -eq 0 -and $symref) {
  foreach ($line in $symref) {
    if ($line -match "ref:\s+refs/heads/(\S+)\s+HEAD") {
      $TargetBranch = $Matches[1]
      break
    }
  }
}

Write-Host "Target branch : $TargetBranch" -ForegroundColor Gray
Write-Host ""
Write-Host "WARNING: This will OVERWRITE the '$TargetBranch' branch on" -ForegroundColor Yellow
Write-Host "         $RepoWeb" -ForegroundColor Yellow
Write-Host "         with the exact files in this folder." -ForegroundColor Yellow
Write-Host ""
$confirm = Read-Host "Type Y and press Enter to continue (or anything else to cancel)"
if ($confirm -notmatch "^[Yy]") {
  Write-Host "Cancelled. No changes were pushed." -ForegroundColor Gray
  Pause-And-Exit 0
}

# Initialize repo if not already initialized
if (-not (Test-Path (Join-Path $ProjectRoot ".git"))) {
  Write-Host "`n[1/4] Initializing local Git repository..." -ForegroundColor Cyan
  & git init 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] git init failed." -ForegroundColor Red
    Pause-And-Exit 1
  }
} else {
  Write-Host "`n[1/4] Using existing local Git repository..." -ForegroundColor Cyan
}

# Ensure git author identity exists locally so commit never fails
$gitName = (& git config user.name 2>$null)
$gitEmail = (& git config user.email 2>$null)
if ([string]::IsNullOrWhiteSpace("$gitName")) {
  & git config user.name "Domokaru"
}
if ([string]::IsNullOrWhiteSpace("$gitEmail")) {
  & git config user.email "Domokaru@users.noreply.github.com"
}

# Configure origin cleanly without throwing on missing remote
Write-Host "[2/4] Pointing 'origin' to $RepoUrl..." -ForegroundColor Cyan
$remotes = @(& git remote 2>$null)
if ($remotes -contains "origin") {
  & git remote set-url origin $RepoUrl
} else {
  & git remote add origin $RepoUrl
}
if ($LASTEXITCODE -ne 0) {
  Write-Host "[ERROR] Failed to configure remote 'origin'." -ForegroundColor Red
  Pause-And-Exit 1
}

# Stage & commit everything respecting .gitignore
Write-Host "[3/4] Staging and committing MediaThang files..." -ForegroundColor Cyan
& git add -A
if ($LASTEXITCODE -ne 0) {
  Write-Host "[ERROR] git add failed." -ForegroundColor Red
  Pause-And-Exit 1
}

& git diff --cached --quiet 2>$null
$hasStagedChanges = ($LASTEXITCODE -ne 0)

& git rev-parse --verify HEAD 2>$null | Out-Null
$hasCommit = ($LASTEXITCODE -eq 0)

if ($hasStagedChanges -or -not $hasCommit) {
  $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm"
  & git commit -m "Update MediaThang ($timestamp)"
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Git commit failed. See message above." -ForegroundColor Red
    Pause-And-Exit 1
  }
} else {
  Write-Host "      Working tree already committed; proceeding to push." -ForegroundColor Gray
}

& git branch -M $TargetBranch
if ($LASTEXITCODE -ne 0) {
  Write-Host "[ERROR] Failed to rename branch to '$TargetBranch'." -ForegroundColor Red
  Pause-And-Exit 1
}

# Push (uses Git Credential Manager / gh CLI if signed in, otherwise offers PAT fallback)
Write-Host "[4/4] Force-pushing to $RepoWeb ($TargetBranch)..." -ForegroundColor Cyan
Write-Host "      If a GitHub sign-in browser window pops up, sign in there." -ForegroundColor Gray

$pushOk = $false
& git push --force --set-upstream origin $TargetBranch
if ($LASTEXITCODE -eq 0) {
  $pushOk = $true
} else {
  Write-Host ""
  Write-Host "Standard push did not authenticate automatically." -ForegroundColor Yellow
  Write-Host "You can push right now using a GitHub Personal Access Token (PAT)." -ForegroundColor Yellow
  Write-Host "Create one in 15 seconds (check 'repo' scope):" -ForegroundColor White
  Write-Host "  https://github.com/settings/tokens/new?scopes=repo&description=MediaThang-Push" -ForegroundColor Cyan
  Write-Host ""
  $securePat = Read-Host "Paste your GitHub Personal Access Token (input is hidden, or press Enter to cancel)" -AsSecureString
  $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePat)
  try {
    $pat = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
  } finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }

  if ([string]::IsNullOrWhiteSpace($pat)) {
    Write-Host "Cancelled. No changes were pushed." -ForegroundColor Gray
    Pause-And-Exit 1
  }

  $rawAuth = [System.Text.Encoding]::ASCII.GetBytes("x-access-token:$($pat.Trim())")
  $b64Auth = [Convert]::ToBase64String($rawAuth)
  $pat = $null

  Write-Host "Retrying push with token (token is kept in memory only, never saved to disk)..." -ForegroundColor Cyan
  & git -c credential.helper= -c "http.https://github.com/.extraheader=AUTHORIZATION: basic $b64Auth" push --force --set-upstream origin $TargetBranch
  if ($LASTEXITCODE -eq 0) {
    $pushOk = $true
  }
}

if ($pushOk) {
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Green
  Write-Host "  SUCCESS! MediaThang is now live on:" -ForegroundColor Green
  Write-Host "  $RepoWeb" -ForegroundColor Green
  Write-Host "============================================================" -ForegroundColor Green
  Pause-And-Exit 0
} else {
  Write-Host ""
  Write-Host "[ERROR] Push failed. Check that:" -ForegroundColor Red
  Write-Host "  1. You have write access to $RepoWeb" -ForegroundColor Yellow
  Write-Host "  2. Your PAT has 'repo' (or Contents: Read & Write) permission" -ForegroundColor Yellow
  Write-Host "  3. Branch protection is not blocking force-pushes on '$TargetBranch'" -ForegroundColor Yellow
  Pause-And-Exit 1
}
