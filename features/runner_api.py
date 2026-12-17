# -*- coding: utf-8 -*-

import os
import re
import signal
import subprocess
import sys
import time

BAT_FORBIDDEN_CHARS = '&|<>^"%!\r\n'


def resolve_path(path, base_dir):
    if not os.path.isabs(path):
        path = os.path.join(base_dir, path)
    return os.path.abspath(path)


def load_scripts(config, base_dir):
    scripts = []
    for item in config.get('scripts', []):
        script_id = item.get('id', '')
        path = item.get('path', '')
        script_type = item.get('type', '').lower()
        if not re.match(r'^[A-Za-z0-9_-]+$', script_id):
            raise ValueError('script id が不正です: ' + script_id)
        if not path:
            raise ValueError('script path がありません: ' + script_id)
        if not script_type:
            script_type = os.path.splitext(path)[1].lower().lstrip('.')
        if script_type not in ('python', 'bat'):
            raise ValueError('script type は python か bat です: ' + script_id)
        resolved = resolve_path(path, base_dir)
        scripts.append({
            'id': script_id,
            'name': item.get('name') or os.path.basename(path),
            'description': item.get('description', ''),
            'type': script_type,
            'path': resolved,
            'defaultArgs': item.get('defaultArgs', ''),
            'cwd': resolve_path(item['cwd'], base_dir) if item.get('cwd') else os.path.dirname(resolved),
            'exists': os.path.isfile(resolved)
        })
    return scripts


def public_script(script):
    return {
        'id': script['id'],
        'name': script['name'],
        'description': script['description'],
        'type': script['type'],
        'path': script['path'],
        'defaultArgs': script['defaultArgs'],
        'exists': script['exists']
    }


def split_args(text):
    args = []
    token = []
    in_quotes = False
    has_token = False
    i = 0

    while i < len(text):
        char = text[i]
        if char.isspace() and not in_quotes:
            if has_token:
                args.append(''.join(token))
                token = []
                has_token = False
            i += 1
            continue

        if char == '\\':
            slash_count = 0
            while i < len(text) and text[i] == '\\':
                slash_count += 1
                i += 1
            if i < len(text) and text[i] == '"':
                token.append('\\' * (slash_count // 2))
                if slash_count % 2:
                    token.append('"')
                else:
                    in_quotes = not in_quotes
                i += 1
            else:
                token.append('\\' * slash_count)
            has_token = True
            continue

        if char == '"':
            in_quotes = not in_quotes
            has_token = True
            i += 1
            continue

        token.append(char)
        has_token = True
        i += 1

    if in_quotes:
        raise ValueError('引き数のダブルクォートが閉じていません')
    if has_token:
        args.append(''.join(token))
    for arg in args:
        if '\x00' in arg:
            raise ValueError('引き数にNUL文字は使えません')
    return args


def validate_bat_args(args):
    for arg in args:
        for char in BAT_FORBIDDEN_CHARS:
            if char in arg:
                raise ValueError('BAT引き数に使えない文字があります: ' + char)


def decode_output(data):
    for encoding in ('utf-8', 'cp932'):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            pass
    return data.decode('utf-8', 'replace')


def trim_output(text, max_chars):
    if len(text) <= max_chars:
        return text, False
    return text[:max_chars], True


def find_script(scripts, script_id):
    for script in scripts:
        if script['id'] == script_id:
            return script
    raise ValueError('setting.jsonにないスクリプトは実行できません')


def process_options():
    if os.name == 'nt':
        return {'creationflags': getattr(subprocess, 'CREATE_NEW_PROCESS_GROUP', 0)}
    return {'start_new_session': True}


def kill_process_tree(process):
    if os.name == 'nt':
        try:
            subprocess.call(
                ['taskkill', '/F', '/T', '/PID', str(process.pid)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL
            )
        except OSError:
            pass
        if process.poll() is None:
            process.kill()
        return
    try:
        os.killpg(process.pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError):
        if process.poll() is None:
            process.kill()


def run_script(query, config, base_dir):
    scripts = load_scripts(config, base_dir)
    script = find_script(scripts, query.get('id', [''])[0])
    if not script['exists']:
        raise ValueError('ファイルが見つかりません: ' + script['path'])
    if not os.path.isdir(script['cwd']):
        raise ValueError('作業フォルダが見つかりません: ' + script['cwd'])

    max_args_chars = int(config.get('maxArgsChars', 4000))
    arg_text = query.get('arguments', [''])[0]
    if len(arg_text) > max_args_chars:
        raise ValueError('引き数が長すぎます')
    args = split_args(arg_text)

    if script['type'] == 'python':
        python_exe = config.get('pythonExe') or sys.executable
        command = [python_exe, script['path']] + args
    else:
        if os.name != 'nt':
            raise ValueError('BATファイルの実行はWindowsのみです')
        validate_bat_args(args)
        command = [script['path']] + args

    timeout = min(max(int(config.get('timeoutSeconds', 30)), 1), 300)
    max_output_chars = min(max(int(config.get('maxOutputChars', 20000)), 1000), 100000)
    started = time.time()
    process = subprocess.Popen(
        command,
        cwd=script['cwd'],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        **process_options()
    )
    timed_out = False
    try:
        stdout, stderr = process.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        timed_out = True
        kill_process_tree(process)
        stdout, stderr = process.communicate()

    stdout_text = decode_output(stdout)
    stderr_text = decode_output(stderr)
    stdout_text, stdout_truncated = trim_output(stdout_text, max_output_chars)
    stderr_text, stderr_truncated = trim_output(stderr_text, max_output_chars)
    return {
        'id': script['id'],
        'name': script['name'],
        'type': script['type'],
        'exitCode': process.returncode,
        'timedOut': timed_out,
        'durationMs': int((time.time() - started) * 1000),
        'stdout': stdout_text,
        'stderr': stderr_text,
        'stdoutTruncated': stdout_truncated,
        'stderrTruncated': stderr_truncated
    }


def handle(action, query, config, base_dir):
    if action == 'list':
        scripts = load_scripts(config, base_dir)
        return {
            'scripts': [public_script(script) for script in scripts],
            'timeoutSeconds': min(max(int(config.get('timeoutSeconds', 30)), 1), 300)
        }
    if action == 'run':
        if query.get('_method', ['GET'])[0] != 'POST':
            raise ValueError('スクリプト実行はPOSTのみです')
        return run_script(query, config, base_dir)
    raise ValueError('未対応のactionです: ' + action)
