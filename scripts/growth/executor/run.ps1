# Daily runner for the growth executor (Task Scheduler "AL Growth Executor", 10:30).
# Updates its own clone of the AL repo first, so the newest executor.mjs always runs.
$ErrorActionPreference = "Continue"
$work = "C:\growth-exec"
New-Item -ItemType Directory -Force $work | Out-Null
if (-not (Test-Path "$work\al\.git")) { gh repo clone adir2112-blip/AL "$work\al" -- --depth 50 }
git -C "$work\al" fetch -q origin main
git -C "$work\al" reset -q --hard origin/main
node "$work\al\scripts\growth\executor\executor.mjs" *>> "$work\run-output.txt"
