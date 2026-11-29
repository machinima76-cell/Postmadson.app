/* Os quadros da câmera e as fotos são decodificados no dispositivo, com jsQR embutido. */
window.QRReader = (() => {
  function decode(canvas, source, w, h, max) {
    if (!w || !h) return '';
    const scale = Math.min(1, max / Math.max(w, h));
    const width = Math.max(1, Math.round(w * scale)),
      height = Math.max(1, Math.round(h * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, width, height);
    return (
      jsQR(ctx.getImageData(0, 0, width, height).data, width, height, {
        inversionAttempts: 'attemptBoth',
      })?.data || ''
    );
  }
  function camera(video, onRead, onStatus, onError) {
    let closed = false,
      stream = null,
      timer = null;
    const canvas = document.createElement('canvas');
    function stop() {
      closed = true;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = null;
      video.pause();
      video.srcObject = null;
      canvas.width = canvas.height = 1;
    }
    function frame() {
      if (closed) return;
      try {
        const result =
          video.readyState >= 2
            ? decode(canvas, video, video.videoWidth, video.videoHeight, 1050)
            : '';
        if (result) {
          stop();
          onRead(result);
          return;
        }
      } catch (_) {
        stop();
        onError('Não foi possível ler os quadros da câmera. Tente uma foto do QR.');
        return;
      }
      timer = setTimeout(frame, 190);
    }
    Promise.resolve().then(async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Error('unsupported');
        const acquired = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        if (closed) {
          acquired.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = acquired;
        video.srcObject = stream;
        await video.play();
        if (closed) return;
        onStatus();
        frame();
      } catch (e) {
        if (closed) return;
        stop();
        onError(
          e.name === 'NotAllowedError'
            ? 'Câmera não autorizada. Permita o acesso nas configurações ou escolha uma foto do QR.'
            : 'Câmera indisponível. Use o APK no celular, escolha uma imagem ou cole o código.',
        );
      }
    });
    return stop;
  }
  async function image(blob) {
    if (!blob || !blob.size || blob.size > 12 * 1024 * 1024)
      throw Error('Escolha uma imagem de até 12 MB.');
    const pic = new Image(),
      url = URL.createObjectURL(blob),
      canvas = document.createElement('canvas');
    try {
      await new Promise((resolve, reject) => {
        pic.onload = resolve;
        pic.onerror = () =>
          reject(Error('Formato de imagem não reconhecido. Tente uma foto JPG ou PNG.'));
        pic.src = url;
      });
      const result = decode(canvas, pic, pic.naturalWidth, pic.naturalHeight, 1900);
      if (!result)
        throw Error('Nenhum QR legível na imagem. Recorte a área do código ou tente outra foto.');
      return result;
    } finally {
      URL.revokeObjectURL(url);
      canvas.width = canvas.height = 1;
    }
  }
  return { camera, image };
})();
