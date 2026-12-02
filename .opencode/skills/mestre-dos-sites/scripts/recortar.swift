// Mestre dos Sites · recorte da pessoa (só no Mac).
// Usa o reconhecimento de pessoas do próprio sistema para tirar o fundo da foto. Não usa internet nem serviço pago.
// Uso: swift recortar.swift <foto.jpg> <saida.png> [<foto2.jpg> <saida2.png> ...]
import Foundation
import Vision
import CoreImage
import AppKit

let args = Array(CommandLine.arguments.dropFirst())
let ctx = CIContext()
var i = 0
while i + 1 < args.count {
    let entrada = URL(fileURLWithPath: args[i]), saida = URL(fileURLWithPath: args[i + 1]); i += 2
    guard let img = CIImage(contentsOf: entrada) else { print("FALHOU \(saida.path) abrir"); continue }
    let pedido = VNGeneratePersonSegmentationRequest()
    pedido.qualityLevel = .accurate
    pedido.outputPixelFormat = kCVPixelFormatType_OneComponent8
    do { try VNImageRequestHandler(ciImage: img, options: [:]).perform([pedido]) } catch { print("FALHOU \(saida.path) \(error.localizedDescription)"); continue }
    guard let buf = pedido.results?.first?.pixelBuffer else { print("FALHOU \(saida.path) sem-mascara"); continue }
    // limpeza da máscara: fica só a pessoa (a maior mancha e as que chegam perto dela em tamanho); objeto solto que veio junto sai
    CVPixelBufferLockBaseAddress(buf, [])
    let w = CVPixelBufferGetWidth(buf), h = CVPixelBufferGetHeight(buf), passo = CVPixelBufferGetBytesPerRow(buf)
    let base = CVPixelBufferGetBaseAddress(buf)!.assumingMemoryBound(to: UInt8.self)
    let g = 4, gw = (w + g - 1) / g, gh = (h + g - 1) / g
    var rotulo = [Int32](repeating: 0, count: gw * gh), tamanhos: [Int] = [0], pilha: [Int] = []
    pilha.reserveCapacity(gw * gh / 4)
    for inicio in 0..<(gw * gh) where rotulo[inicio] == 0 && base[(inicio / gw) * g * passo + (inicio % gw) * g] > 110 {
        let id = Int32(tamanhos.count); var n = 0
        rotulo[inicio] = id; pilha.append(inicio)
        while let c = pilha.popLast() {
            n += 1
            let cx = c % gw, cy = c / gw
            for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                let x = cx + dx, y = cy + dy
                if x < 0 || y < 0 || x >= gw || y >= gh { continue }
                let k = y * gw + x
                if rotulo[k] == 0 && base[y * g * passo + x * g] > 110 { rotulo[k] = id; pilha.append(k) }
            }
        }
        tamanhos.append(n)
    }
    let maior = tamanhos.max() ?? 0
    var fica = [Bool](repeating: false, count: tamanhos.count)
    for k in 1..<max(1, tamanhos.count) where tamanhos[k] * 3 >= maior { fica[k] = true }
    // medidas: quanto da foto é pessoa, se encosta no topo (cabeça cortada) e nas laterais
    var dentro = 0, noTopo = 0, linhasNaBorda = 0
    var x0 = w, x1 = 0, y0 = h, y1 = 0
    let faixa = max(1, h / 25)
    for y in 0..<h {
        var borda = false
        let gy = min(gh - 1, y / g)
        for x in 0..<w {
            let v = base[y * passo + x]
            if v == 0 { continue }
            // vizinhança da grade: a borda fina da pessoa cai em célula vazia ao lado de uma célula que fica
            let gx = min(gw - 1, x / g)
            var ok = false
            for (dx, dy) in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)] {
                let ax = gx + dx, ay = gy + dy
                if ax < 0 || ay < 0 || ax >= gw || ay >= gh { continue }
                if fica[Int(rotulo[ay * gw + ax])] { ok = true; break }
            }
            if !ok { base[y * passo + x] = 0; continue }
            // borda mais firme: a névoa fraca que o reconhecimento deixa em volta do cabelo (cor da parede) some
            let firme = (Int(v) - 48) * 255 / (210 - 48)
            base[y * passo + x] = UInt8(max(0, min(255, firme)))
            if firme <= 0 { continue }
            if v > 40 { if x < x0 { x0 = x }; if x > x1 { x1 = x }; if y < y0 { y0 = y }; if y > y1 { y1 = y } }
            if v > 128 { dentro += 1; if y < faixa { noTopo += 1 }; if x < 3 || x > w - 4 { borda = true } }
        }
        if borda { linhasNaBorda += 1 }
    }
    CVPixelBufferUnlockBaseAddress(buf, [])
    var mascara = CIImage(cvPixelBuffer: buf)
    mascara = mascara.transformed(by: CGAffineTransform(scaleX: img.extent.width / mascara.extent.width, y: img.extent.height / mascara.extent.height))
    // borda sem contorno claro do fundo antigo: encolhe um fio e suaviza
    let fio = max(1.0, Double(img.extent.width) / 1100.0)
    mascara = mascara.clampedToExtent().applyingFilter("CIMorphologyMinimum", parameters: ["inputRadius": fio])
        .applyingFilter("CIGaussianBlur", parameters: ["inputRadius": fio * 0.9]).cropped(to: img.extent)
    // enquadra na pessoa: sem sobra transparente em volta, para a composição encostar certo
    var corte = img.extent
    if x1 > x0 && y1 > y0 {
        let sx = img.extent.width / CGFloat(w), sy = img.extent.height / CGFloat(h), folga = img.extent.width * 0.012
        let ex = max(0, CGFloat(x0) * sx - folga), dx = min(img.extent.width, CGFloat(x1 + 1) * sx + folga)
        let cima = max(0, CGFloat(y0) * sy - folga), baixo = min(img.extent.height, CGFloat(y1 + 1) * sy)
        corte = CGRect(x: img.extent.minX + ex, y: img.extent.minY + (img.extent.height - baixo), width: dx - ex, height: baixo - cima)
    }
    guard let filtro = CIFilter(name: "CIBlendWithMask") else { print("FALHOU \(saida.path) filtro"); continue }
    filtro.setValue(img, forKey: kCIInputImageKey)
    filtro.setValue(CIImage(color: CIColor(red: 0, green: 0, blue: 0, alpha: 0)).cropped(to: img.extent), forKey: kCIInputBackgroundImageKey)
    filtro.setValue(mascara, forKey: kCIInputMaskImageKey)
    guard let pronto = filtro.outputImage, let cg = ctx.createCGImage(pronto, from: corte),
          let png = NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:]) else { print("FALHOU \(saida.path) compor"); continue }
    do { try png.write(to: saida) } catch { print("FALHOU \(saida.path) gravar"); continue }
    print(String(format: "OK %@ cobertura=%.3f topo=%.3f laterais=%.3f", saida.path, Double(dentro) / Double(w * h), Double(noTopo) / Double(w * faixa), Double(linhasNaBorda) / Double(h)))
}
