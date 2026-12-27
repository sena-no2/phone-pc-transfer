# -*- coding: utf-8 -*-
"""从 Cherri 源码重建、修正 iCloud 文件夹引用并调用免费 Shortcuty 服务签名。

用法（在解压后的交付目录内，需要现有 Cherri v3、Python 3 和 Node.js）:
    python 构建.py --cherri ".../cherri-bin/cherri.exe" --node ".../node.exe"
可选: --unsigned-only 只生成待签名 plist；--sign-url URL 改用兼容的签名服务。
"""
import argparse, os, plistlib, shutil, subprocess, sys
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
ROOT = Path(__file__).resolve().parent
NAME = '发送到iCloud手机发送'
SOURCE = ROOT / 'send-to-icloud.cherri'
UNSIGNED = ROOT / f'{NAME}_unsigned.shortcut'
SIGNED = ROOT / f'{NAME}.shortcut'
FOLDER = {
    'filename': '手机发送',
    'displayName': '手机发送',
    'fileLocation': {
        'WFFileLocationType': 'iCloud',
        'fileProviderDomainID': 'com.apple.CloudDocs.MobileDocumentsFileProvider',
        'relativeSubpath': 'com~apple~CloudDocs/手机发送',
    },
}

def make_plist(cherri):
    cmd = [str(cherri), str(SOURCE), '--skip-sign', '--no-ansi']
    result = subprocess.run(cmd, cwd=str(ROOT), stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    if result.returncode != 0:
        raise SystemExit(result.stdout.decode('utf-8', 'replace'))
    plist = plistlib.loads(UNSIGNED.read_bytes())
    saves = [a for a in plist['WFWorkflowActions'] if a['WFWorkflowActionIdentifier'] == 'is.workflow.actions.documentpicker.save']
    if len(saves) != 2:
        raise SystemExit(f'预期两个 Save File 分支，实际 {len(saves)} 个')
    for action in saves:
        # Cherri 的 rawAction 会把内嵌字典编译成 WFDictionaryFieldValue；
        # 但 Save File 的 WFFolder 必须是直接的 WFDocumentReference 字典。
        action['WFWorkflowActionParameters']['WFFolder'] = FOLDER
    return plistlib.dumps(plist, fmt=plistlib.FMT_XML, sort_keys=False)

def sign(node, url):
    cmd = [str(node), str(ROOT / 'sign_request.mjs'), str(UNSIGNED), str(SIGNED), url]
    result = subprocess.run(cmd, cwd=str(ROOT))
    if result.returncode != 0 or not SIGNED.exists() or not SIGNED.read_bytes().startswith(b'AEA1\0'):
        raise SystemExit('签名未成功；待签名 XML 已保留，可稍后重试。')

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--cherri', default=os.environ.get('CHERRI', ''))
    p.add_argument('--node', default=os.environ.get('NODE', ''))
    p.add_argument('--unsigned-only', action='store_true')
    p.add_argument('--sign-url', default='https://sign.shortcuty.app/sign')
    args = p.parse_args()
    cherri = args.cherri or shutil.which('cherri')
    if not cherri or not Path(cherri).is_file():
        raise SystemExit('请用 --cherri 指定 cherri.exe 路径，或把 cherri 加入 PATH。')
    xml = make_plist(cherri)
    # 不留未修正的 Cherri 原始产物。保留的是已注入 WFFolder 的待签名 XML。
    UNSIGNED.write_bytes(xml)
    print(f'待签名 XML 已生成：{len(xml)} 字节，UTF-8，plistlib 可解析。', flush=True)
    if args.unsigned_only:
        return
    node = args.node or shutil.which('node')
    if not node or not Path(node).is_file():
        raise SystemExit('待签名 XML 已保留。请用 --node 指定 Node.js 路径，再重试签名。')
    sign(node, args.sign_url)

if __name__ == '__main__':
    main()