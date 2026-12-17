(function () {
  DevDashboard.register({
    id: 'runner',
    title: 'スクリプト実行',
    render: function (container) {
      container.innerHTML =
        '<div class="runner-feature">' +
        '  <div class="runner-form">' +
        '    <label class="field"><span>スクリプト</span><select id="runner-script"></select></label>' +
        '    <div id="runner-description" class="muted"></div>' +
        '    <label class="field"><span>引き数</span><input id="runner-args" type="text" placeholder="例: --input data.csv &quot;C:/path with space&quot;"></label>' +
        '    <div class="muted">スペース区切り。空白を含む値はダブルクォートで囲みます。BATでは &amp; | &lt; &gt; ^ &quot; % ! は使えません。</div>' +
        '    <button id="runner-run" type="button">実行</button>' +
        '    <span id="runner-status" class="status muted"></span>' +
        '  </div>' +
        '  <section class="runner-result">' +
        '    <h2>実行結果</h2>' +
        '    <div id="runner-meta" class="muted">未実行</div>' +
        '    <h3>標準出力</h3>' +
        '    <pre id="runner-stdout" class="output"></pre>' +
        '    <h3>エラー出力</h3>' +
        '    <pre id="runner-stderr" class="output"></pre>' +
        '  </section>' +
        '</div>';

      var scriptSelect = document.getElementById('runner-script');
      var description = document.getElementById('runner-description');
      var argsInput = document.getElementById('runner-args');
      var runButton = document.getElementById('runner-run');
      var status = document.getElementById('runner-status');
      var meta = document.getElementById('runner-meta');
      var stdout = document.getElementById('runner-stdout');
      var stderr = document.getElementById('runner-stderr');
      var scripts = [];

      function currentScript() {
        for (var i = 0; i < scripts.length; i++) {
          if (scripts[i].id === scriptSelect.value) return scripts[i];
        }
        return null;
      }

      function showSelectedScript() {
        var script = currentScript();
        if (!script) return;
        description.textContent = script.description || script.path;
        argsInput.value = script.defaultArgs || '';
      }

      function fillScripts(items) {
        scriptSelect.textContent = '';
        items.forEach(function (script) {
          var option = document.createElement('option');
          option.value = script.id;
          option.textContent = script.name + ' (' + script.type + ')' + (script.exists ? '' : ' - ファイルなし');
          scriptSelect.appendChild(option);
        });
        showSelectedScript();
      }

      function setRunning(running) {
        runButton.disabled = running;
        runButton.textContent = running ? '実行中...' : '実行';
      }

      scriptSelect.onchange = showSelectedScript;
      runButton.onclick = function () {
        var script = currentScript();
        if (!script) {
          status.textContent = '実行するスクリプトがありません';
          return;
        }
        setRunning(true);
        status.textContent = '実行中...';
        meta.textContent = '';
        stdout.textContent = '';
        stderr.textContent = '';
        DevDashboard.api('runner', 'run', {
          id: script.id,
          arguments: argsInput.value
        }, function (data) {
          setRunning(false);
          status.textContent = '';
          var state = data.timedOut ? 'タイムアウト' : '終了コード ' + data.exitCode;
          meta.textContent = data.name + ' / ' + state + ' / ' + data.durationMs + ' ms';
          stdout.textContent = data.stdout || '';
          stderr.textContent = data.stderr || '';
          if (data.stdoutTruncated) stdout.textContent += '\n[出力が長いため省略されました]';
          if (data.stderrTruncated) stderr.textContent += '\n[出力が長いため省略されました]';
        }, function (message) {
          setRunning(false);
          status.textContent = message;
          meta.textContent = '実行失敗';
        }, 'POST');
      };

      status.textContent = '読み込み中...';
      DevDashboard.api('runner', 'list', {}, function (data) {
        scripts = data.scripts || [];
        if (!scripts.length) {
          status.textContent = 'setting.jsonのrunner.scriptsに実行対象を追加してください';
          return;
        }
        status.textContent = '';
        fillScripts(scripts);
      }, function (message) {
        status.textContent = message;
      });
    }
  });
}());
