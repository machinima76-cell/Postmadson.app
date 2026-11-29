#!/usr/bin/env python3
"""Confere o checksum e se a interface do APK é exatamente a do repositório."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
apk = root / 'apk/Prumo.apk'
assets = root / 'android/app/src/main/assets'
expected = (root / 'apk/Prumo.apk.sha256').read_text().split()[0]
if sha256(apk.read_bytes()).hexdigest() != expected:
    raise SystemExit('Checksum do APK divergente.')
with ZipFile(apk) as package:
    if package.testzip() or not package.read('classes.dex').startswith(b'dex\n') or not package.read('AndroidManifest.xml').startswith(b'\x03\x00'):
        raise SystemExit('Contêiner APK, DEX ou manifesto inválido.')
    source_files = {p.relative_to(assets).as_posix() for p in assets.rglob('*') if p.is_file()}
    packed_files = {p[7:] for p in package.namelist() if p.startswith('assets/') and not p.endswith('/')}
    if source_files != packed_files:
        raise SystemExit('Lista de assets divergente. Gere o APK novamente.')
    for name in source_files:
        if (assets / name).read_bytes() != package.read('assets/' + name):
            raise SystemExit(f'Asset divergente: {name}. Gere o APK novamente.')
print('APK íntegro; DEX, manifesto e todos os assets presentes e conferidos.')
