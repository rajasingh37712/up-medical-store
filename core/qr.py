from reportlab.graphics.barcode import qrencoder


def svg(text: str) -> str:
    qr = qrencoder.QRCode(None, qrencoder.QRErrorCorrectLevel.M)
    qr.addData(text)
    qr.make()
    n = qr.getModuleCount()
    path = "".join(f"M{c + 4} {r + 4}h1v1h-1z" for r in range(n) for c in range(n) if qr.isDark(r, c))
    size = n + 8  # 4-module quiet zone
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" shape-rendering="crispEdges">'
            f'<rect width="{size}" height="{size}" fill="#fff"/><path d="{path}" fill="#000"/></svg>')
