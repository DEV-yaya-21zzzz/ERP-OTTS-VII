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

function Render-DocumentToGraphics([System.Drawing.Graphics]$g, $doc, [float]$pageWidth, [float]$margin, [bool]$isThermal, [int]$invoiceIdx = -1) {
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $cw = $pageWidth - ($margin * 2)
    $y = $margin

    $fontFamily = "Tahoma"
    $baseSize = if ($doc.paperSize -eq "thermal_58") { 8.0 } elseif ($isThermal) { 9.0 } else { 10.0 }
    $fTitle = New-Object System.Drawing.Font($fontFamily, ($baseSize + 3.0), [System.Drawing.FontStyle]::Bold)
    $fBold  = New-Object System.Drawing.Font($fontFamily, $baseSize, [System.Drawing.FontStyle]::Bold)
    $fReg   = New-Object System.Drawing.Font($fontFamily, $baseSize, [System.Drawing.FontStyle]::Regular)
    $fSmall = New-Object System.Drawing.Font($fontFamily, ($baseSize - 1.5), [System.Drawing.FontStyle]::Regular)

    $bBlack = [System.Drawing.Brushes]::Black
    $bGray  = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(71, 85, 105))
    $pThick = New-Object System.Drawing.Pen([System.Drawing.Color]::Black, 1.5)
    $pThin  = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(203, 213, 225), 0.75)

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
        $bGray.Dispose(); $pThick.Dispose(); $pThin.Dispose()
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

    if ($doc.paperSize -eq "thermal_58") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("Thermal58", 228, 1200)
    } elseif ($doc.paperSize -eq "thermal_80") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("Thermal80", 315, 1400)
    } elseif ($doc.paperSize -eq "a5") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("A5", 583, 827)
    } elseif ($doc.paperSize -eq "a6") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("A6", 413, 583)
    } elseif ($doc.paperSize -eq "letter") {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("Letter", 850, 1100)
    } else {
        $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("A4", 827, 1169)
    }

    if ((-not $isThermal) -and ($doc.orientation -eq "landscape")) {
        $pd.DefaultPageSettings.Landscape = $true
    }

    $script:pageCursor = 0
    $totalPages = if ($doc.kind -eq "invoices" -and $doc.invoices.Count -gt 1) { $doc.invoices.Count } else { 1 }
    $pd.add_PrintPage({
        param($sender, $e)
        $pw = [float]$e.PageBounds.Width
        $mg = if ($isThermal) { 11.0 } else { 38.0 }
        if ($null -ne $doc.margins) {
            if ($doc.margins.mode -eq "none") {
                $mg = 0.0
            } elseif ($doc.margins.mode -eq "custom" -and $null -ne $doc.margins.left) {
                $mg = [float](([double]$doc.margins.left) * 96.0 / 25.4)
            }
        }
        $idx = if ($doc.kind -eq "invoices") { $script:pageCursor } else { -1 }
        $state = $e.Graphics.Save()
        if ($null -ne $doc.scale -and $doc.scale.mode -eq "custom" -and $null -ne $doc.scale.percent) {
            $sf = [Math]::Max(0.25, [Math]::Min(2.0, ([double]$doc.scale.percent) / 100.0))
            if ($sf -ne 1.0) {
                $e.Graphics.ScaleTransform([float]$sf, [float]$sf)
            }
        }
        [void](Render-DocumentToGraphics $e.Graphics $doc $pw $mg $isThermal $idx)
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
    $rawJson = [System.IO.File]::ReadAllText($PayloadPath, [System.Text.Encoding]::UTF8)
    $doc = $rawJson | ConvertFrom-Json
    $widthPx = if ($doc.paperSize -eq "thermal_58") { 384 } else { 576 }

    # First pass on temporary graphics to compute exact height
    $probeBmp = New-Object System.Drawing.Bitmap($widthPx, 2400, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $probeG = [System.Drawing.Graphics]::FromImage($probeBmp)
    $probeG.Clear([System.Drawing.Color]::White)
    $exactH = Render-DocumentToGraphics $probeG $doc ([float]$widthPx) 12.0 $true -1
    $probeG.Dispose()
    $probeBmp.Dispose()

    $finalH = [Math]::Min(2400, [Math]::Max(80, $exactH))
    $bmp = New-Object System.Drawing.Bitmap($widthPx, $finalH, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::White)
    [void](Render-DocumentToGraphics $g $doc ([float]$widthPx) 12.0 $true -1)
    $g.Dispose()

    $widthBytes = [int][Math]::Ceiling($widthPx / 8.0)
    $rasterBytes = New-Object byte[] ($widthBytes * $finalH)
    for ($py = 0; $py -lt $finalH; $py++) {
        for ($px = 0; $px -lt $widthPx; $px++) {
            $c = $bmp.GetPixel($px, $py)
            $lum = ($c.R * 0.299) + ($c.G * 0.587) + ($c.B * 0.114)
            if ($lum -lt 160) {
                $byteIdx = ($py * $widthBytes) + [int][Math]::Floor($px / 8)
                $bitIdx = 7 - ($px % 8)
                $rasterBytes[$byteIdx] = $rasterBytes[$byteIdx] -bor (1 -shl $bitIdx)
            }
        }
    }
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
                throw new Exception("StartDocPrinter failed (Win32 error " + Marshal.GetLastWin32Error() + ")");
            }
            try {
                if (!StartPagePrinter(hPrinter)) {
                    throw new Exception("StartPagePrinter failed (Win32 error " + Marshal.GetLastWin32Error() + ")");
                }
                IntPtr pUnmanaged = Marshal.AllocCoTaskMem(bytes.Length);
                try {
                    Marshal.Copy(bytes, 0, pUnmanaged, bytes.Length);
                    int written = 0;
                    if (!WritePrinter(hPrinter, pUnmanaged, bytes.Length, out written)) {
                        throw new Exception("WritePrinter failed (Win32 error " + Marshal.GetLastWin32Error() + ")");
                    }
                } finally {
                    Marshal.FreeCoTaskMem(pUnmanaged);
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
