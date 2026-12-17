#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import importlib
import json
import os
import re
import sys
from io import open
try:
    from urllib.parse import parse_qs
except ImportError:
    from urlparse import parse_qs

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)


def load_settings():
    with open(os.path.join(BASE_DIR, 'setting.json'), 'r', encoding='utf-8') as f:
        return json.load(f)


def write_json(payload, status=200):
    reasons = {200: '200 OK', 400: '400 Bad Request', 404: '404 Not Found', 500: '500 Internal Server Error'}
    body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    out = sys.stdout.buffer if hasattr(sys.stdout, 'buffer') else sys.stdout
    header = (
        'Status: ' + reasons.get(status, str(status)) + '\r\n'
        'Content-Type: application/json; charset=utf-8\r\n'
        'Cache-Control: no-store\r\n'
        '\r\n'
    ).encode('ascii')
    out.write(header)
    out.write(body)


def first(query, name, default=''):
    values = query.get(name)
    if not values:
        return default
    return values[0]


def find_feature(settings, feature_id):
    for feature in settings.get('features', []):
        if feature.get('id') == feature_id:
            return feature
    return None


def read_query():
    method = os.environ.get('REQUEST_METHOD', 'GET').upper()
    query = parse_qs(os.environ.get('QUERY_STRING', ''), keep_blank_values=True)
    query['_method'] = [method]
    if method == 'POST':
        try:
            length = int(os.environ.get('CONTENT_LENGTH', '0') or '0')
        except ValueError:
            length = 0
        stream = sys.stdin.buffer if hasattr(sys.stdin, 'buffer') else sys.stdin
        body = stream.read(length)
        if isinstance(body, bytes):
            body = body.decode('utf-8')
        query.update(parse_qs(body, keep_blank_values=True))
    return query


def main():
    try:
        settings = load_settings()
        if os.environ.get('REQUEST_METHOD', 'GET').upper() == 'POST' and os.environ.get('HTTP_X_DEV_DASHBOARD') != '1':
            raise ValueError('ダッシュボード以外からのPOSTは受け付けません')
        if settings.get('requireAuthenticatedUser', True) and not (os.environ.get('REMOTE_USER') or os.environ.get('AUTH_USER')):
            raise ValueError('認証済みユーザーでのみ利用できます')
        query = read_query()
        feature_id = first(query, 'feature')
        action = first(query, 'action')

        if not re.match(r'^[a-z0-9_]+$', feature_id or ''):
            raise ValueError('feature が不正です')
        if not re.match(r'^[a-z0-9_]+$', action or ''):
            raise ValueError('action が不正です')

        feature = find_feature(settings, feature_id)
        if not feature or not feature.get('enabled', True) or not feature.get('api'):
            raise ValueError('APIが有効な機能ではありません: ' + feature_id)

        module = importlib.import_module('features.' + feature_id + '_api')
        data = module.handle(action, query, settings.get(feature_id, {}), BASE_DIR)
        write_json({'ok': True, 'data': data})
    except Exception as exc:
        write_json({'ok': False, 'error': str(exc)}, 500)


if __name__ == '__main__':
    main()
