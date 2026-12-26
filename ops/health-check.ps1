param(
  [string]$HealthUrl = "https://visacheckerbd.com/api/health",
  [int]$TimeoutSec = 15
)

$ErrorActionPreference = "Stop"
$webhook = $env:VISA_HEALTH_ALERT_WEBHOOK

try {
  $response = Invoke-RestMethod -Uri $HealthUrl -Method Get -TimeoutSec $TimeoutSec
  $issues = @()

  if (-not $response.ok) { $issues += "API reports ok=false" }
  if (-not $response.mail) { $issues += "SMTP is not configured" }
  if (-not $response.ai) { $issues += "AI client is not configured" }

  if ($issues.Count -eq 0) {
    Write-Output "HEALTHY $HealthUrl ($($response.time))"
    exit 0
  }

  $message = "UNHEALTHY ${HealthUrl}: $($issues -join '; ')"
} catch {
  $message = "UNREACHABLE ${HealthUrl}: $($_.Exception.Message)"
}

[Console]::Error.WriteLine($message)
if ($webhook) {
  try {
    Invoke-RestMethod -Uri $webhook -Method Post -ContentType "application/json" `
      -Body (@{ text = $message; status = "failure"; url = $HealthUrl } | ConvertTo-Json -Compress) `
      -TimeoutSec $TimeoutSec | Out-Null
    Write-Output "Failure alert sent to configured webhook."
  } catch {
    [Console]::Error.WriteLine("Alert delivery failed: $($_.Exception.Message)")
  }
}
exit 1
