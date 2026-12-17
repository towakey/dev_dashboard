(function () {
  var registry = [];

  function xhrText(url, callback, method, body) {
    var xhr = new XMLHttpRequest();
    method = method || 'GET';
    xhr.open(method, url, true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        callback(null, xhr.responseText);
      } else {
        callback(new Error('HTTP ' + xhr.status));
      }
    };
    xhr.onerror = function () {
      callback(new Error('通信エラー'));
    };
    if (method === 'POST') {
      xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded; charset=utf-8');
      xhr.setRequestHeader('X-Dev-Dashboard', '1');
    }
    xhr.send(body || null);
  }

  function parseJson(text) {
    return JSON.parse(text);
  }

  function queryString(params) {
    var parts = [];
    for (var key in params) {
      if (params.hasOwnProperty(key) && params[key] !== undefined && params[key] !== null) {
        parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(params[key]));
      }
    }
    return parts.join('&');
  }

  window.DevDashboard = {
    register: function (feature) {
      registry.push(feature);
    },
    api: function (feature, action, params, onSuccess, onError, method) {
      params = params || {};
      params.feature = feature;
      params.action = action;
      var url = 'api.py?' + queryString(params);
      var body = null;
      if (method === 'POST') {
        url = 'api.py';
        body = queryString(params);
      }
      xhrText(url, function (err, text) {
        if (err) {
          onError('API通信に失敗しました: ' + err.message);
          return;
        }
        var response;
        try {
          response = parseJson(text);
        } catch (e) {
          onError('API応答をJSONとして読めませんでした');
          return;
        }
        if (!response.ok) {
          onError(response.error || 'APIエラー');
          return;
        }
        onSuccess(response.data);
      }, method, body);
    }
  };

  function loadScript(src, callback) {
    var script = document.createElement('script');
    script.src = src;
    script.onload = function () { callback(null); };
    script.onerror = function () { callback(new Error(src + ' を読み込めませんでした')); };
    document.head.appendChild(script);
  }

  function loadScripts(features, index, callback) {
    if (index >= features.length) {
      callback(null);
      return;
    }
    loadScript(features[index].script, function (err) {
      if (err) {
        callback(err);
        return;
      }
      loadScripts(features, index + 1, callback);
    });
  }

  function findRegistered(id) {
    for (var i = 0; i < registry.length; i++) {
      if (registry[i].id === id) return registry[i];
    }
    return null;
  }

  function showError(message) {
    var content = document.getElementById('feature-content');
    content.textContent = message;
    content.className = 'feature-content error';
  }

  function activate(feature, settings) {
    var nav = document.getElementById('feature-nav');
    var buttons = nav.getElementsByTagName('button');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].className = buttons[i].getAttribute('data-feature-id') === feature.id ? 'active' : '';
    }
    var content = document.getElementById('feature-content');
    content.className = 'feature-content';
    content.textContent = '';
    feature.render(content, settings[feature.id] || {}, settings);
  }

  function buildNav(configured, settings) {
    var nav = document.getElementById('feature-nav');
    nav.textContent = '';
    var firstFeature = null;

    configured.forEach(function (conf) {
      var feature = findRegistered(conf.id);
      if (!feature) return;
      if (!firstFeature) firstFeature = feature;
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = conf.title || feature.title || conf.id;
      button.setAttribute('data-feature-id', conf.id);
      button.onclick = function () { activate(feature, settings); };
      nav.appendChild(button);
    });

    if (firstFeature) {
      activate(firstFeature, settings);
    } else {
      showError('有効な機能がありません');
    }
  }

  function init() {
    xhrText('setting.json?_=' + new Date().getTime(), function (err, text) {
      if (err) {
        showError('setting.json を読み込めませんでした');
        return;
      }
      var settings;
      try {
        settings = parseJson(text);
      } catch (e) {
        showError('setting.json のJSONが不正です');
        return;
      }

      document.getElementById('app-title').textContent = settings.title || '開発ダッシュボード';
      var configured = (settings.features || []).filter(function (feature) {
        return feature.enabled !== false && feature.script;
      });
      loadScripts(configured, 0, function (loadErr) {
        if (loadErr) {
          showError(loadErr.message);
          return;
        }
        buildNav(configured, settings);
      });
    });
  }

  init();
}());
