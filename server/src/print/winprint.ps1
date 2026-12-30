param(
    [Parameter(Mandatory=$true)][ValidateSet("list", "gdi", "raster", "raw")][string]$Action,
    [string]$PayloadPath = "",
    [string]$PrinterName = "",
    [string]$OutputPath = "",
    [string]$InputPath = "",
    [int]$Copies = 1
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing

function Get-TextHasArabic([string]$text) {
    if ([string]::IsNullOrEmpty($text)) { return $false }
    return [System.Text.RegularExpressions.Regex]::IsMatch($text, "[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]")
}

function Decode-Base64Image([string]$dataUrl) {
    if ([string]::IsNullOrWhiteSpace($dataUrl)) { return $null }
    $idx = $dataUrl.IndexOf("base64,")
    if ($idx -lt 0) { return $null }
    try {
        $b64 = $dataUrl.Substring($idx + 7)
        $bytes = [Convert]::FromBase64String($b64)
        $ms = New-Object System.IO.MemoryStream(,$bytes)
        return [System.Drawing.Image]::FromStream($ms)
    } catch {
        return $null
    }
}

function Draw-AlignedText(
    [System.Drawing.Graphics]$g,
    [string]$text,
    [System.Drawing.Font]$font,
    [System.Drawing.Brush]$brush,
    [float]$x,
    [float]$y,
    [float]$width,
    [string]$align = "auto"
) {
    if ([string]::IsNullOrEmpty($text)) { return 0 }
    $sf = New-Object System.Drawing.StringFormat
    $isAr = Get-TextHasArabic $text
    if ($isAr) {
        $sf.FormatFlags = [System.Drawing.StringFormatFlags]::DirectionRightToLeft
    }
    if ($align -eq "right") {
        $sf.Alignment = if ($isAr) { [System.Drawing.StringAlignment]::Near } else { [System.Drawing.StringAlignment]::Far }
    } elseif ($align -eq "center") {
        $sf.Alignment = [System.Drawing.StringAlignment]::Center
    } else {
        $sf.Alignment = [System.Drawing.StringAlignment]::Near
    }
    $rect = New-Object System.Drawing.RectangleF($x, $y, $width, 2000)
    $measured = $g.MeasureString($text, $font, [int][Math]::Ceiling($width), $sf)
    $g.DrawString($text, $font, $brush, $rect, $sf)
    $sf.Dispose()
    return [float]$measured.Height
}

function Draw-KeyVal(
    [System.Drawing.Graphics]$g,
    [string]$label,
    [string]$val,
    [System.Drawing.Font]$font,
    [System.Drawing.Brush]$brush,
    [float]$x,
    [float]$y,
    [float]$width
) {
    $h1 = Draw-AlignedText $g $label $font $brush $x $y ($width * 0.58) "auto"
    $h2 = Draw-AlignedText $g $val $font $brush ($x + $width * 0.42) $y ($width * 0.58) "right"
    return [Math]::Max($h1, $h2)
}

function Render-DocumentToGraphics([System.Drawing.Graphics]$g, $doc, [float]$pageWidth, [float]$margin, [bool]$isThermal, [int]$invoiceIdx = -1, [bool]$isRaster = $false) {
    $g.TextRenderingHint = if ($isRaster) {
        [System.Drawing.Text.TextRenderingHint]::SingleBitPerPixelGridFit
    } else {
        [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    }
    $cw = $pageWidth - ($margin * 2)
    $y = $margin

    $fontFamily = "Tahoma"
    $baseSize = if ($isRaster) {
        if ($doc.paperSize -eq "thermal_58") { 13.0 } else { 16.5 }
    } elseif ($doc.paperSize -eq "thermal_58") {
        8.0
    } elseif ($isThermal) {
        9.0
    } else {
        10.0
    }
    $titleBoost = if ($isRaster) { 5.0 } else { 3.0 }
    $smallDrop = if ($isRaster) { 2.5 } else { 1.5 }
    $fTitle = New-Object System.Drawing.Font($fontFamily, ($baseSize + $titleBoost), [System.Drawing.FontStyle]::Bold)
    $fBold  = New-Object System.Drawing.Font($fontFamily, $baseSize, [System.Drawing.FontStyle]::Bold)
    $fReg   = New-Object System.Drawing.Font($fontFamily, $baseSize, [System.Drawing.FontStyle]::Regular)
    $fSmall = New-Object System.Drawing.Font($fontFamily, [Math]::Max(6.5, ($baseSize - $smallDrop)), [System.Drawing.FontStyle]::Regular)

    $bBlack = [System.Drawing.Brushes]::Black
    $bGray  = if ($isRaster) { [System.Drawing.Brushes]::Black } else { New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(71, 85, 105)) }
    $disposeGray = (-not $isRaster)
    $pThick = New-Object System.Drawing.Pen([System.Drawing.Color]::Black, $(if ($isRaster) { 2.5 } else { 1.5 }))
    $pThin  = New-Object System.Drawing.Pen($(if ($isRaster) { [System.Drawing.Color]::Black } else { [System.Drawing.Color]::FromArgb(203, 213, 225) }), $(if ($isRaster) { 1.0 } else { 0.75 }))

    try {
        # Store header
        $logo = Decode-Base64Image $doc.store.storeLogo
        if ($null -ne $logo) {
            $ls = if ($isThermal) { 42 } else { 52 }
            $g.DrawImage($logo, $margin, $y, $ls, $ls)
            $logo.Dispose()
            $y += $ls + 6
        }
        $y += (Draw-AlignedText $g $doc.store.storeName $fTitle $bBlack $margin $y $cw "auto") + 2
        if ($doc.store.address) {
            $y += (Draw-AlignedText $g $doc.store.address $fSmall $bGray $margin $y $cw "auto") + 1
        }
        if ($doc.store.phone) {
            $y += (Draw-AlignedText $g ("Tel: " + $doc.store.phone) $fSmall $bGray $margin $y $cw "auto") + 1
        }
        if ((-not $isThermal) -and $doc.store.taxId) {
            $y += (Draw-AlignedText $g ("NIF / Tax ID: " + $doc.store.taxId) $fSmall $bGray $margin $y $cw "auto") + 1
        }
        $y += 4

        if ($doc.kind -eq "invoices") {
            $list = if ($invoiceIdx -ge 0) { @($doc.invoices[$invoiceIdx]) } else { $doc.invoices }
            foreach ($inv in $list) {
                $disp = if ($inv.displayName) { $inv.displayName } else { $inv.invoiceNumber }
                $y += (Draw-AlignedText $g $disp $fBold $bBlack $margin $y $cw "auto") + 1
                $y += (Draw-AlignedText $g ($inv.createdAt + " - " + $inv.typeLabel) $fSmall $bGray $margin $y $cw "auto") + 4
                $g.DrawLine($pThick, $margin, $y, ($margin + $cw), $y)
                $y += 6

                if ($null -ne $inv.customer -and $inv.customer.name) {
                    $y += (Draw-AlignedText $g ("Customer: " + $inv.customer.name) $fBold $bBlack $margin $y $cw "auto") + 1
                    if ($inv.customer.phone) {
                        $y += (Draw-AlignedText $g ("Phone: " + $inv.customer.phone) $fSmall $bGray $margin $y $cw "auto") + 1
                    }
                    if ($inv.customer.address) {
                        $y += (Draw-AlignedText $g ("To: " + $inv.customer.address) $fSmall $bGray $margin $y $cw "auto") + 1
                    }
                    if ($inv.customer.company) {
                        $shipText = "Delivery: " + $inv.customer.company
                        if ($inv.customer.trackingNumber) { $shipText += " (" + $inv.customer.trackingNumber + ")" }
                        $y += (Draw-AlignedText $g $shipText $fSmall $bGray $margin $y $cw "auto") + 2
                    }
                    $g.DrawLine($pThin, $margin, $y, ($margin + $cw), $y)
                    $y += 5
                }

                $colQty = $cw * 0.14
                $colTot = $cw * 0.30
                $colName = $cw - $colQty - $colTot
                [void](Draw-AlignedText $g "Item" $fBold $bGray $margin $y $colName "left")
                [void](Draw-AlignedText $g "Qty" $fBold $bGray ($margin + $colName) $y $colQty "right")
                $hdrH = Draw-AlignedText $g "Total" $fBold $bGray ($margin + $colName + $colQty) $y $colTot "right"
                $y += $hdrH + 3
                $g.DrawLine($pThin, $margin, $y, ($margin + $cw), $y)
                $y += 4

                foreach ($it in $inv.items) {
                    $hItem = Draw-AlignedText $g $it.name $fReg $bBlack $margin $y $colName "auto"
                    [void](Draw-AlignedText $g ([string]$it.quantity) $fReg $bBlack ($margin + $colName) $y $colQty "right")
                    $hPrice = Draw-AlignedText $g $it.lineTotalFormatted $fBold $bBlack ($margin + $colName + $colQty) $y $colTot "right"
                    $y += [Math]::Max($hItem, $hPrice) + 3
                }

                $g.DrawLine($pThin, $margin, $y, ($margin + $cw), $y)
                $y += 4
                $y += (Draw-KeyVal $g "Goods total" $inv.totals.goodsTotalFormatted $fReg $bBlack $margin $y $cw) + 2
                if ($inv.totals.discount -gt 0) {
                    $y += (Draw-KeyVal $g "Discount" ("-" + $inv.totals.discountFormatted) $fReg $bBlack $margin $y $cw) + 2
                }
                if ($inv.isOrder -and $inv.totals.deliveryFee -gt 0) {
                    $y += (Draw-KeyVal $g "Delivery fee" $inv.totals.deliveryFeeFormatted $fReg $bBlack $margin $y $cw) + 2
                }
                $g.DrawLine($pThick, $margin, $y, ($margin + $cw), $y)
                $y += 4
                $y += (Draw-KeyVal $g "Grand Total" $inv.totals.grandTotalFormatted $fTitle $bBlack $margin $y $cw) + 3
                if ($null -ne $inv.totals.amountReceivedFormatted) {
                    $y += (Draw-KeyVal $g "Paid" $inv.totals.amountReceivedFormatted $fReg $bBlack $margin $y $cw) + 2
                }
                if ($null -ne $inv.totals.changeDueFormatted -and $inv.totals.changeDue -gt 0) {
                    $y += (Draw-KeyVal $g "Change" $inv.totals.changeDueFormatted $fReg $bBlack $margin $y $cw) + 2
                }
                $y += 6
                $g.DrawLine($pThin, $margin, $y, ($margin + $cw), $y)
                $y += 4
                $y += (Draw-AlignedText $g ("Thank you - " + $doc.store.storeName) $fSmall $bGray $margin $y $cw "center") + 3
                $metaStr = "Ref: " + $inv.invoiceNumber
                if ($inv.serialCode) { $metaStr += " | SN: " + $inv.serialCode }
                if ($inv.integrityCode) { $metaStr += " | HMAC: " + $inv.integrityCode }
                $y += (Draw-AlignedText $g $metaStr $fSmall $bGray $margin $y $cw "center") + 10
            }
        } elseif ($doc.kind -eq "zreport") {
            $zr = $doc.zreport
            $y += (Draw-AlignedText $g "Daily Close Report (Z)" $fBold $bBlack $margin $y $cw "auto") + 2
            $y += (Draw-AlignedText $g ("Date: " + $zr.date) $fSmall $bGray $margin $y $cw "auto") + 4
            $g.DrawLine($pThick, $margin, $y, ($margin + $cw), $y)
            $y += 6
            $y += (Draw-KeyVal $g "Invoices" ([string]$zr.invoiceCount) $fReg $bBlack $margin $y $cw) + 2
            $y += (Draw-KeyVal $g "Items sold" ([string]$zr.itemsCount) $fReg $bBlack $margin $y $cw) + 2
            $y += (Draw-KeyVal $g "Net sales" $zr.sellFormatted $fBold $bBlack $margin $y $cw) + 2
            $y += (Draw-KeyVal $g "Discounts" $zr.discountFormatted $fReg $bBlack $margin $y $cw) + 2
            $y += (Draw-KeyVal $g "Delivery fees" $zr.deliveryFormatted $fReg $bBlack $margin $y $cw) + 2
            $y += (Draw-KeyVal $g "Cost of goods" $zr.buyFormatted $fReg $bBlack $margin $y $cw) + 2
            $y += (Draw-KeyVal $g "Gross profit" $zr.profitFormatted $fBold $bBlack $margin $y $cw) + 4
            $g.DrawLine($pThick, $margin, $y, ($margin + $cw), $y)
            $y += 6
            $y += (Draw-KeyVal $g "Cash invoices" ([string]$zr.cashInvoices) $fReg $bBlack $margin $y $cw) + 2
            $y += (Draw-KeyVal $g "Cash received" $zr.cashReceivedFormatted $fReg $bBlack $margin $y $cw) + 2
            $y += (Draw-KeyVal $g "Change given" $zr.cashChangeFormatted $fReg $bBlack $margin $y $cw) + 2
            $y += (Draw-KeyVal $g "Cash in drawer" $zr.cashDrawerFormatted $fTitle $bBlack $margin $y $cw) + 8
        } elseif ($doc.kind -eq "labels") {
            $patterns = @(
                "11011001100","11001101100","11001100110","10010011000","10010001100","10001001100",
                "10011001000","10011000100","10001100100","11001001000","11001000100","11000100100",
                "10110011100","10011011100","10011001110","10111001100","10011101100","10011100110",
                "11001110010","11001011100","11001001110","11011100100","11001110100","11101101110",
                "11101001100","11100101100","11100100110","11101100100","11100110100","11100110010",
                "11011011000","11011000110","11000110110","10100011000","10001011000","10001000110",
                "10110001000","10001101000","10001100010","11010001000","11000101000","11000100010",
                "10110111000","10110001110","10001101110","10111011000","10111000110","10001110110",
                "11101110110","11010001110","11000101110","11011101000","11011100010","11011101110",
                "11101011000","11101000110","11100010110","11101101000","11101100010","11100011010",
                "11101111010","11001000010","11110001010","10100110000","10100001100","10010110000",
                "10010000110","10000101100","10000100110","10110010000","10110000100","10011010000",
                "10011000010","10000110100","10000110010","11000010010","11001010000","11110111010",
                "11000010100","10001111010","10100111100","10010111100","10010011110","10111100100",
                "10011110100","10011110010","11110100100","11110010100","11110010010","11011011110",
                "11011110110","11110110110","10101111000","10100011110","10001011110","10111101000",
                "10111100010","11110101000","11110100010","10111011110","10111101110","11101011110",
                "11110101110","11010000100","11010010000","11010011100","1100011101011"
            )
            $labels = if ($invoiceIdx -ge 0 -and $invoiceIdx -lt $doc.labels.Count) { @($doc.labels[$invoiceIdx]) } else { $doc.labels }
            foreach ($lbl in $labels) {
                $y += (Draw-AlignedText $g $lbl.name $fBold $bBlack $margin $y $cw "center") + 2
                $y += (Draw-AlignedText $g $lbl.priceFormatted $fTitle $bBlack $margin $y $cw "center") + 2
                if ($lbl.hasPromo -and $lbl.oldPriceFormatted) {
                    $y += (Draw-AlignedText $g ("Was: " + $lbl.oldPriceFormatted) $fSmall $bGray $margin $y $cw "center") + 2
                }
                $codeStr = [string]$lbl.code
                if (-not [string]::IsNullOrWhiteSpace($codeStr)) {
                    $vals = @(104) # START B
                    $sum = 104
                    $pos = 1
                    foreach ($ch in $codeStr.ToCharArray()) {
                        $v = [int]$ch - 32
                        if ($v -lt 0 -or $v -gt 95) { continue }
                        $vals += $v
                        $sum += $v * $pos
                        $pos += 1
                    }
                    $vals += ($sum % 103)
                    $vals += 106 # STOP
                    $bits = ($vals | ForEach-Object { $patterns[$_] }) -join ""
                    $barAreaW = $cw * 0.92
                    $modW = [Math]::Max(1.0, ($barAreaW / [Math]::Max(1, $bits.Length)))
                    $drawW = $modW * $bits.Length
                    $bx = $margin + (($cw - $drawW) / 2.0)
                    $barH = if ($isRaster) { 78.0 } else { 36.0 }
                    for ($i = 0; $i -lt $bits.Length; $i++) {
                        if ($bits[$i] -eq '1') {
                            $g.FillRectangle($bBlack, ($bx + ($i * $modW)), $y, ([float]$modW + 0.15), $barH)
                        }
                    }
                    $y += $barH + 3
                    $y += (Draw-AlignedText $g $codeStr $fSmall $bBlack $margin $y $cw "center") + 4
                }
                if ($labels.Count -gt 1) {
                    $g.DrawLine($pThin, $margin, $y, ($margin + $cw), $y)
                    $y += 10
                }
            }
        } else {
            $tst = $doc.test
            $g.DrawLine($pThick, $margin, $y, ($margin + $cw), $y)
            $y += 6
            $y += (Draw-AlignedText $g $tst.messageEn $fBold $bBlack $margin $y $cw "auto") + 4
            $y += (Draw-AlignedText $g $tst.messageAr $fBold $bBlack $margin $y $cw "auto") + 6
            $g.DrawLine($pThin, $margin, $y, ($margin + $cw), $y)
            $y += 4
            foreach ($row in $tst.sampleItems) {
                $y += (Draw-KeyVal $g ($row.name + " x" + $row.qty) $row.total $fReg $bBlack $margin $y $cw) + 2
            }
            $g.DrawLine($pThick, $margin, $y, ($margin + $cw), $y)
            $y += 4
            $y += (Draw-KeyVal $g "Total" $tst.totalFormatted $fTitle $bBlack $margin $y $cw) + 6
            $y += (Draw-AlignedText $g $tst.printedAt $fSmall $bGray $margin $y $cw "auto") + 8
        }

        return [int][Math]::Ceiling($y + $margin)
    } finally {
        $fTitle.Dispose(); $fBold.Dispose(); $fReg.Dispose(); $fSmall.Dispose()
        if ($disposeGray) { $bGray.Dispose() }
        $pThick.Dispose(); $pThin.Dispose()
    }
}

if ($Action -eq "list") {
    $ps = New-Object System.Drawing.Printing.PrinterSettings
    $defaultName = $ps.PrinterName
    $results = @()
    if (Get-Command Get-Printer -ErrorAction SilentlyContinue) {
        $printers = Get-Printer
        foreach ($p in $printers) {
            $results += @{
                name = $p.Name
                driver = $p.DriverName
                port = $p.PortName
                status = [string]$p.PrinterStatus
                isDefault = ($p.Name -eq $defaultName)
            }
        }
    } else {
        foreach ($name in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
            $results += @{
                name = $name
                driver = ""
                port = ""
                status = "Normal"
                isDefault = ($name -eq $defaultName)
            }
        }
    }
    Write-Output ($results | ConvertTo-Json -Compress -Depth 3)
    exit 0
}

if ($Action -eq "gdi") {
    $rawJson = [System.IO.File]::ReadAllText($PayloadPath, [System.Text.Encoding]::UTF8)
    $doc = $rawJson | ConvertFrom-Json
    $isThermal = ($doc.paperSize -eq "thermal_80" -or $doc.paperSize -eq "thermal_58")

    $pd = New-Object System.Drawing.Printing.PrintDocument
    $pd.PrintController = New-Object System.Drawing.Printing.StandardPrintController
    if (-not [string]::IsNullOrWhiteSpace($PrinterName)) {
        $pd.PrinterSettings.PrinterName = $PrinterName
    }
    $pd.PrinterSettings.Copies = [Math]::Max(1, $Copies)
    if (-not [string]::IsNullOrWhiteSpace($OutputPath)) {
        $pd.PrinterSettings.PrintToFile = $true
        $pd.PrinterSettings.PrintFileName = $OutputPath
    }

    if ($doc.paperSize -eq "label_40x30") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("Label40x30", 157, 118)
    } elseif ($doc.paperSize -eq "label_50x30") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("Label50x30", 197, 118)
    } elseif ($doc.paperSize -eq "label_58x30") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("Label58x30", 228, 118)
    } elseif ($doc.paperSize -eq "label_58x40") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("Label58x40", 228, 157)
    } elseif ($doc.paperSize -eq "custom" -and $doc.kind -eq "labels") {
        $lw = [int][Math]::Round(([double]$doc.customWidthMm) / 25.4 * 100.0)
        $lh = [int][Math]::Round(([double]$doc.customHeightMm) / 25.4 * 100.0)
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("LabelCustom", [Math]::Max(80, $lw), [Math]::Max(60, $lh))
    } elseif ($doc.paperSize -eq "thermal_58") {
        $probeW = 228
        $probeBmp = New-Object System.Drawing.Bitmap($probeW, 4000, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
        $probeG = [System.Drawing.Graphics]::FromImage($probeBmp)
        $measuredH = Render-DocumentToGraphics $probeG $doc ([float]$probeW) 11.0 $true -1 $false
        $probeG.Dispose(); $probeBmp.Dispose()
        $paperH = [Math]::Max(250, [Math]::Min(4000, $measuredH + 24))
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("Thermal58", $probeW, $paperH)
    } elseif ($doc.paperSize -eq "thermal_80") {
        $probeW = 315
        $probeBmp = New-Object System.Drawing.Bitmap($probeW, 4000, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
        $probeG = [System.Drawing.Graphics]::FromImage($probeBmp)
        $measuredH = Render-DocumentToGraphics $probeG $doc ([float]$probeW) 11.0 $true -1 $false
        $probeG.Dispose(); $probeBmp.Dispose()
        $paperH = [Math]::Max(250, [Math]::Min(4000, $measuredH + 24))
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("Thermal80", $probeW, $paperH)
    } elseif ($doc.paperSize -eq "a5") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("A5", 583, 827)
    } elseif ($doc.paperSize -eq "a6") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("A6", 413, 583)
    } elseif ($doc.paperSize -eq "letter") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("Letter", 850, 1100)
    } else {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("A4", 827, 1169)
    }

    $isLabel = ($doc.kind -eq "labels")
    if ((-not $isThermal) -and (-not $isLabel) -and ($doc.orientation -eq "landscape")) {
        $pd.DefaultPageSettings.Landscape = $true
    }

    $script:pageCursor = 0
    $totalPages = if ($doc.kind -eq "invoices" -and $doc.invoices.Count -gt 1) {
        $doc.invoices.Count
    } elseif ($isLabel -and $doc.labels.Count -gt 1) {
        $doc.labels.Count
    } else {
        1
    }
    $pd.add_PrintPage({
        param($sender, $e)
        $pw = [float]$e.PageBounds.Width
        $mg = if ($isLabel) { 6.0 } elseif ($isThermal) { 11.0 } else { 38.0 }
        if ($null -ne $doc.margins) {
            if ($doc.margins.mode -eq "none") {
                $mg = 0.0
            } elseif ($doc.margins.mode -eq "custom" -and $null -ne $doc.margins.left) {
                $mg = [float](([double]$doc.margins.left) * 96.0 / 25.4)
            }
        }
        $idx = if ($doc.kind -eq "invoices" -or $isLabel) { $script:pageCursor } else { -1 }
        $state = $e.Graphics.Save()
        if ($null -ne $doc.scale -and $doc.scale.mode -eq "custom" -and $null -ne $doc.scale.percent) {
            $sf = [Math]::Max(0.25, [Math]::Min(2.0, ([double]$doc.scale.percent) / 100.0))
            if ($sf -ne 1.0) {
                $e.Graphics.ScaleTransform([float]$sf, [float]$sf)
            }
        }
        [void](Render-DocumentToGraphics $e.Graphics $doc $pw $mg $isThermal $idx $false)
        $e.Graphics.Restore($state)
        $script:pageCursor += 1
        $e.HasMorePages = ($script:pageCursor -lt $totalPages)
    })
    $pd.Print()
    $pd.Dispose()
    Write-Output '{"ok":true}'
    exit 0
}

if ($Action -eq "raster") {
    $rasterCs = @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public class ThermalRasterHelper {
    public static byte[] ToMonochrome(Bitmap bmp, int widthBytes, int threshold) {
        int w = bmp.Width;
        int h = bmp.Height;
        byte[] output = new byte[widthBytes * h];
        Rectangle rect = new Rectangle(0, 0, w, h);
        BitmapData data = bmp.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
        try {
            int stride = Math.Abs(data.Stride);
            byte[] pixels = new byte[stride * h];
            Marshal.Copy(data.Scan0, pixels, 0, pixels.Length);
            for (int y = 0; y < h; y++) {
                int rowOffset = y * stride;
                int outRow = y * widthBytes;
                for (int x = 0; x < w; x++) {
                    int idx = rowOffset + (x * 3);
                    byte b = pixels[idx];
                    byte g = pixels[idx + 1];
                    byte r = pixels[idx + 2];
                    int lum = (r * 299 + g * 587 + b * 114) / 1000;
                    if (lum < threshold) {
                        output[outRow + (x >> 3)] |= (byte)(1 << (7 - (x & 7)));
                    }
                }
            }
        } finally {
            bmp.UnlockBits(data);
        }
        return output;
    }
}
'@
    Add-Type -TypeDefinition $rasterCs -Language CSharp -ReferencedAssemblies System.Drawing

    $rawJson = [System.IO.File]::ReadAllText($PayloadPath, [System.Text.Encoding]::UTF8)
    $doc = $rawJson | ConvertFrom-Json
    $widthPx = if ($doc.paperSize -eq "thermal_58") { 384 } else { 576 }

    # First pass on temporary graphics to compute exact height
    $probeBmp = New-Object System.Drawing.Bitmap($widthPx, 4000, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $probeG = [System.Drawing.Graphics]::FromImage($probeBmp)
    $probeG.Clear([System.Drawing.Color]::White)
    $exactH = Render-DocumentToGraphics $probeG $doc ([float]$widthPx) 16.0 $true -1 $true
    $probeG.Dispose()
    $probeBmp.Dispose()

    $finalH = [Math]::Min(4000, [Math]::Max(80, $exactH))
    $bmp = New-Object System.Drawing.Bitmap($widthPx, $finalH, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::White)
    [void](Render-DocumentToGraphics $g $doc ([float]$widthPx) 16.0 $true -1 $true)
    $g.Dispose()

    $widthBytes = [int][Math]::Ceiling($widthPx / 8.0)
    $rasterBytes = [ThermalRasterHelper]::ToMonochrome($bmp, $widthBytes, 175)
    $bmp.Dispose()

    # Header: 2 bytes widthBytes (LE), 4 bytes height (LE), followed by raw raster bits
    $ms = New-Object System.IO.MemoryStream
    $bw = New-Object System.IO.BinaryWriter($ms)
    $bw.Write([uint16]$widthBytes)
    $bw.Write([uint32]$finalH)
    $bw.Write($rasterBytes)
    $bw.Flush()
    [System.IO.File]::WriteAllBytes($OutputPath, $ms.ToArray())
    $bw.Dispose()
    $ms.Dispose()
    Write-Output (@{ ok = $true; widthBytes = $widthBytes; height = $finalH } | ConvertTo-Json -Compress)
    exit 0
}

if ($Action -eq "raw") {
    $cs = @'
using System;
using System.Runtime.InteropServices;

public class RawPrinterHelper {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public class DOCINFO {
        [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
    }

    [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
    public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.drv", SetLastError = true)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFO di);

    [DllImport("winspool.drv", SetLastError = true)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", SetLastError = true)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", SetLastError = true)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", SetLastError = true)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);

    public static void SendBytes(string printerName, byte[] bytes) {
        IntPtr hPrinter;
        if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero)) {
            throw new Exception("OpenPrinter failed for '" + printerName + "' (Win32 error " + Marshal.GetLastWin32Error() + ")");
        }
        try {
            DOCINFO di = new DOCINFO { pDocName = "ERP-OTTS RAW Print", pDataType = "RAW" };
            if (!StartDocPrinter(hPrinter, 1, di)) {
                int err = Marshal.GetLastWin32Error();
                string hint = (err == 1804)
                    ? " - Driver does not accept RAW datatype (use Xprinter V3 driver or switch engine to windows_gdi)."
                    : "";
                throw new Exception("StartDocPrinter failed (Win32 error " + err + ")" + hint);
            }
            try {
                if (!StartPagePrinter(hPrinter)) {
                    throw new Exception("StartPagePrinter failed (Win32 error " + Marshal.GetLastWin32Error() + ")");
                }
                try {
                    const int chunkSize = 4096;
                    byte[] chunk = new byte[chunkSize];
                    IntPtr pUnmanaged = Marshal.AllocCoTaskMem(chunkSize);
                    try {
                        int offset = 0;
                        while (offset < bytes.Length) {
                            int len = Math.Min(chunkSize, bytes.Length - offset);
                            Buffer.BlockCopy(bytes, offset, chunk, 0, len);
                            Marshal.Copy(chunk, 0, pUnmanaged, len);
                            int written = 0;
                            if (!WritePrinter(hPrinter, pUnmanaged, len, out written)) {
                                throw new Exception("WritePrinter failed (Win32 error " + Marshal.GetLastWin32Error() + ")");
                            }
                            if (written <= 0) {
                                throw new Exception("WritePrinter wrote 0 bytes at offset " + offset);
                            }
                            offset += written;
                        }
                    } finally {
                        Marshal.FreeCoTaskMem(pUnmanaged);
                    }
                } finally {
                    EndPagePrinter(hPrinter);
                }
            } finally {
                EndDocPrinter(hPrinter);
            }
        } finally {
            ClosePrinter(hPrinter);
        }
    }
}
'@
    Add-Type -TypeDefinition $cs -Language CSharp
    $bytes = [System.IO.File]::ReadAllBytes($InputPath)
    [RawPrinterHelper]::SendBytes($PrinterName, $bytes)
    Write-Output '{"ok":true}'
    exit 0
}
