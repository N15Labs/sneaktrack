$baseUrl = "http://127.0.0.1:5001/sneaktrack-142e0/europe-west1"

Write-Host "`n🔥 Testing SneakTrack Cloud Functions on Emulator" -ForegroundColor Cyan

### 1. Test uploadRaffles
Write-Host "`n📦 Testing uploadRaffles..." -ForegroundColor Yellow
$response = Invoke-RestMethod -Uri "$baseUrl/uploadRaffles" -Method Get
if ($response.success -eq $true) {
  Write-Host "✅ uploadRaffles passed: $($response | ConvertTo-Json -Compress)" -ForegroundColor Green
} else {
  Write-Host "❌ uploadRaffles failed: $($response | ConvertTo-Json -Compress)" -ForegroundColor Red
}

### 2. Test scrapeRetailer
Write-Host "`n🛍️ Testing scrapeRetailer..." -ForegroundColor Yellow
$body = @{ url = "https://www.nike.com/gb/t/air-force-1-07-mens-shoes-jKx5sm/DV0788-101"; retailer = "Nike" } | ConvertTo-Json
$response = Invoke-RestMethod -Uri "$baseUrl/scrapeRetailer" -Method Post -Body $body -ContentType "application/json"
if ($response.success -eq $true) {
  Write-Host "✅ scrapeRetailer passed: $($response | ConvertTo-Json -Compress)" -ForegroundColor Green
} else {
  Write-Host "❌ scrapeRetailer failed: $($response | ConvertTo-Json -Compress)" -ForegroundColor Red
}

### 3. Test getRetailerPrices
Write-Host "`n📈 Testing getRetailerPrices with SKU and name..." -ForegroundColor Yellow
$response = Invoke-RestMethod -Uri "$baseUrl/getRetailerPrices?name=Air%20Force%201&sku=DV0788-101" -Method Get
if ($response.results.Count -gt 0) {
  Write-Host "✅ getRetailerPrices passed: $($response | ConvertTo-Json -Compress)" -ForegroundColor Green
} else {
  Write-Host "❌ getRetailerPrices failed: $($response | ConvertTo-Json -Compress)" -ForegroundColor Red
}

Write-Host "`n🎉 All tests complete!" -ForegroundColor Cyan
