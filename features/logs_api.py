# -*- coding: utf-8 -*-

import os


def resolve_root(config, base_dir):
    root = config.get('root', './logs')
    if not os.path.isabs(root):
        root = os.path.join(base_dir, root)
    return os.path.realpath(root)


def norm(path):
    return os.path.normcase(os.path.realpath(path))


def is_inside(root, path):
    try:
        return os.path.commonpath([norm(root), norm(path)]) == norm(root)
    except ValueError:
        return False


def extensions(config):
    exts = config.get('extensions', [])
    return tuple([x.lower() for x in exts])


def allowed_file(path, exts):
    if not exts:
        return True
    return os.path.splitext(path)[1].lower() in exts


def rel_path(root, path):
    return os.path.relpath(path, root).replace(os.sep, '/')


def list_files(config, base_dir):
    root = resolve_root(config, base_dir)
    exts = extensions(config)
    recursive = config.get('recursive', True)
    max_files = int(config.get('maxFiles', 1000))
    files = []
    truncated = False

    if not os.path.isdir(root):
        return {'root': root, 'rootExists': False, 'files': [], 'truncated': False}

    def add_file(path):
        if len(files) >= max_files:
            return False
        if not allowed_file(path, exts):
            return True
        try:
            st = os.stat(path)
        except OSError:
            return True
        files.append({
            'path': rel_path(root, path),
            'name': os.path.basename(path),
            'size': st.st_size,
            'modified': int(st.st_mtime)
        })
        return True

    if recursive:
        stop = False
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames.sort()
            for filename in sorted(filenames):
                if not add_file(os.path.join(dirpath, filename)):
                    truncated = True
                    stop = True
                    break
            if stop:
                break
    else:
        for filename in sorted(os.listdir(root)):
            path = os.path.join(root, filename)
            if os.path.isfile(path) and not add_file(path):
                truncated = True
                break

    files.sort(key=lambda x: x['modified'], reverse=True)
    return {'root': root, 'rootExists': True, 'files': files, 'truncated': truncated}


def trim_utf8_boundary(data):
    start = 0
    end = len(data)
    while start < end and 0x80 <= data[start] <= 0xbf:
        start += 1
    for i in range(max(start, end - 4), end):
        b = data[i]
        if 0xc2 <= b <= 0xdf:
            length = 2
        elif 0xe0 <= b <= 0xef:
            length = 3
        elif 0xf0 <= b <= 0xf4:
            length = 4
        else:
            continue
        if i + length > end:
            end = i
            break
    return data[start:end]


def decode_text(data):
    try:
        return data.decode('utf-8'), 'utf-8'
    except UnicodeDecodeError:
        pass

    trimmed = trim_utf8_boundary(data)
    if trimmed != data:
        try:
            return trimmed.decode('utf-8'), 'utf-8'
        except UnicodeDecodeError:
            pass

    try:
        return data.decode('cp932'), 'cp932'
    except UnicodeDecodeError:
        pass
    return data.decode('utf-8', 'replace'), 'utf-8'


def preview_file(query, config, base_dir):
    root = resolve_root(config, base_dir)
    exts = extensions(config)
    rel = query.get('path', [''])[0]
    if not rel or os.path.isabs(rel):
        raise ValueError('path が不正です')

    path = os.path.abspath(os.path.join(root, rel))
    if not is_inside(root, path):
        raise ValueError('ログフォルダ外のファイルは表示できません')
    if not os.path.isfile(path):
        raise ValueError('ファイルが見つかりません')
    if not allowed_file(path, exts):
        raise ValueError('対象外の拡張子です')

    preview_bytes = min(int(config.get('previewBytes', 65536)), 1024 * 1024)
    size = os.path.getsize(path)
    tail = config.get('tailPreview', True)
    truncated = size > preview_bytes

    with open(path, 'rb') as f:
        if tail and truncated:
            f.seek(size - preview_bytes)
            data = f.read(preview_bytes)
        else:
            data = f.read(preview_bytes)

    text, encoding = decode_text(data)
    return {
        'path': rel_path(root, path),
        'name': os.path.basename(path),
        'size': size,
        'modified': int(os.path.getmtime(path)),
        'encoding': encoding,
        'truncated': truncated,
        'tail': bool(tail and truncated),
        'content': text
    }


def handle(action, query, config, base_dir):
    if action == 'list':
        return list_files(config, base_dir)
    if action == 'preview':
        return preview_file(query, config, base_dir)
    raise ValueError('未対応のactionです: ' + action)
