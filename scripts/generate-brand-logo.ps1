Add-Type -AssemblyName System.Drawing

$projectRoot = Split-Path -Parent $PSScriptRoot
$outputDirectory = Join-Path $projectRoot 'public'
$navy = '#24364B'
$blue = '#456A8A'

function New-BrandPath($commands) {
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $x = 0; $y = 0
    foreach ($command in $commands) {
        switch ($command[0]) {
            'M' { $path.StartFigure(); $x = $command[1]; $y = $command[2] }
            'L' { $path.AddLine($x, $y, $command[1], $command[2]); $x = $command[1]; $y = $command[2] }
            'C' { $path.AddBezier($x, $y, $command[1], $command[2], $command[3], $command[4], $command[5], $command[6]); $x = $command[5]; $y = $command[6] }
            'Z' { $path.CloseFigure() }
        }
    }
    return ,$path
}

function Convert-BrandPathToSvg($path) {
    $points = $path.PathPoints
    $types = $path.PathTypes
    $parts = New-Object System.Collections.Generic.List[string]
    $culture = [System.Globalization.CultureInfo]::InvariantCulture
    function Format-BrandPoint($point) {
        return $point.X.ToString('0.##', $culture) + ' ' + $point.Y.ToString('0.##', $culture)
    }
    for ($index = 0; $index -lt $points.Length; $index++) {
        $kind = $types[$index] -band 7
        if ($kind -eq 0) { $parts.Add('M' + (Format-BrandPoint $points[$index])) }
        elseif ($kind -eq 1) { $parts.Add('L' + (Format-BrandPoint $points[$index])) }
        elseif ($kind -eq 3) {
            $parts.Add('C' + (Format-BrandPoint $points[$index]) + ' ' + (Format-BrandPoint $points[$index + 1]) + ' ' + (Format-BrandPoint $points[$index + 2]))
            $index += 2
        }
        if (($types[$index] -band 128) -ne 0) { $parts.Add('Z') }
    }
    return $parts -join ' '
}

$upper = New-BrandPath @(
    @('M',52,10), @('L',26,10), @('L',10,26), @('L',10,36),
    @('L',29,36), @('L',36,27), @('L',21,27), @('L',28,20), @('L',44,20), @('Z')
)
$lower = New-BrandPath @(
    @('M',41,27), @('L',54,27), @('L',54,40), @('L',38,56),
    @('L',12,56), @('L',19,47), @('L',35,47), @('L',43,39), @('L',31,39), @('Z')
)

$word = New-Object System.Drawing.Drawing2D.GraphicsPath
$family = New-Object System.Drawing.FontFamily('Segoe UI')
$origin = New-Object System.Drawing.PointF(0,0)
$word.AddString('Sahayak', $family, [int][System.Drawing.FontStyle]::Regular, 41, $origin, [System.Drawing.StringFormat]::GenericTypographic)
$bounds = $word.GetBounds()
$matrix = New-Object System.Drawing.Drawing2D.Matrix
$matrix.Translate([single](68 - $bounds.X), [single]((64 - $bounds.Height) / 2 - $bounds.Y))
$word.Transform($matrix)
$width = [int][Math]::Ceiling($word.GetBounds().Right + 3)

$markPaths = '<path fill="' + $navy + '" d="' + (Convert-BrandPathToSvg $upper) + '" />' +
    '<path fill="' + $blue + '" d="' + (Convert-BrandPathToSvg $lower) + '" />'
$wordPath = '<path fill="' + $navy + '" d="' + (Convert-BrandPathToSvg $word) + '" />'
$svgStart = '<svg xmlns="http://www.w3.org/2000/svg" role="img" '
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $outputDirectory 'sahayak-mark.svg'), ($svgStart + 'viewBox="0 0 64 64"><title>Sahayak symbol</title>' + $markPaths + '</svg>'), $utf8)
[System.IO.File]::WriteAllText((Join-Path $outputDirectory 'sahayak-logo.svg'), ($svgStart + 'viewBox="0 0 ' + $width + ' 64"><title>Sahayak</title>' + $markPaths + $wordPath + '</svg>'), $utf8)

$bitmap = New-Object System.Drawing.Bitmap(($width * 4), (64 * 4), [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.ScaleTransform(4, 4)
foreach ($shape in @(@($upper, $navy), @($lower, $blue), @($word, $navy))) {
    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($shape[1]))
    $graphics.FillPath($brush, $shape[0])
    $brush.Dispose()
}
$bitmap.Save((Join-Path $outputDirectory 'sahayak-logo.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose(); $bitmap.Dispose(); $matrix.Dispose(); $word.Dispose(); $family.Dispose()
$upper.Dispose(); $lower.Dispose()
