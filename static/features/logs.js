(function () {
  function formatDate(epoch) {
    if (!epoch) return '';
    var d = new Date(epoch * 1000);
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
      pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  function formatSize(size) {
    if (size < 1024) return size + ' B';
    if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB';
    return (size / 1024 / 1024).toFixed(1) + ' MB';
  }

  function cell(row, text, className) {
    var td = document.createElement('td');
    if (className) td.className = className;
    td.textContent = text;
    row.appendChild(td);
    return td;
  }

  DevDashboard.register({
    id: 'logs',
    title: 'ログ閲覧',
    render: function (container) {
      container.innerHTML =
        '<div class="logs-feature">' +
        '  <div class="toolbar">' +
        '    <input id="log-filter" type="search" placeholder="ファイル名で絞り込み">' +
        '    <select id="log-sort">' +
        '      <option value="modified-desc">更新日が新しい順</option>' +
        '      <option value="modified-asc">更新日が古い順</option>' +
        '      <option value="name-asc">名前順</option>' +
        '      <option value="name-desc">名前逆順</option>' +
        '      <option value="size-desc">サイズ大きい順</option>' +
        '      <option value="size-asc">サイズ小さい順</option>' +
        '    </select>' +
        '    <button id="log-reload" type="button">再読込</button>' +
        '  </div>' +
        '  <div id="log-status" class="status muted">読み込み中...</div>' +
        '  <div class="log-panels">' +
        '    <section class="log-list-panel">' +
        '      <table class="log-table">' +
        '        <thead><tr><th>ファイル</th><th>更新日時</th><th>サイズ</th></tr></thead>' +
        '        <tbody id="log-list"></tbody>' +
        '      </table>' +
        '    </section>' +
        '    <section class="log-preview-panel">' +
        '      <h2 id="log-preview-title">ログ未選択</h2>' +
        '      <div id="log-preview-meta" class="muted"></div>' +
        '      <pre id="log-preview-content" class="log-content">左の一覧からファイルを選択してください。</pre>' +
        '    </section>' +
        '  </div>' +
        '</div>';

      var filterInput = document.getElementById('log-filter');
      var sortSelect = document.getElementById('log-sort');
      var reloadButton = document.getElementById('log-reload');
      var status = document.getElementById('log-status');
      var listBody = document.getElementById('log-list');
      var previewTitle = document.getElementById('log-preview-title');
      var previewMeta = document.getElementById('log-preview-meta');
      var previewContent = document.getElementById('log-preview-content');
      var files = [];
      var selectedPath = null;

      function compare(a, b) {
        var sort = sortSelect.value;
        if (sort === 'modified-asc') return a.modified - b.modified;
        if (sort === 'name-asc') return a.path.localeCompare(b.path);
        if (sort === 'name-desc') return b.path.localeCompare(a.path);
        if (sort === 'size-desc') return b.size - a.size;
        if (sort === 'size-asc') return a.size - b.size;
        return b.modified - a.modified;
      }

      function visibleFiles() {
        var keyword = filterInput.value.toLowerCase();
        return files.filter(function (file) {
          return !keyword || file.path.toLowerCase().indexOf(keyword) !== -1;
        }).sort(compare);
      }

      function selectFile(file) {
        selectedPath = file.path;
        renderList();
        previewTitle.textContent = file.path;
        previewMeta.textContent = '読み込み中...';
        previewContent.textContent = '';
        DevDashboard.api('logs', 'preview', { path: file.path }, function (data) {
          if (selectedPath !== data.path) return;
          var range = data.truncated ? (data.tail ? '末尾のみ表示' : '先頭のみ表示') : '全文表示';
          previewMeta.textContent = formatDate(data.modified) + ' / ' + formatSize(data.size) + ' / ' + data.encoding + ' / ' + range;
          previewContent.textContent = data.content;
        }, function (message) {
          previewMeta.textContent = '';
          previewContent.textContent = message;
        });
      }

      function refreshSelectedFile() {
        if (!selectedPath) return;
        for (var i = 0; i < files.length; i++) {
          if (files[i].path === selectedPath) {
            selectFile(files[i]);
            return;
          }
        }
        selectedPath = null;
        previewTitle.textContent = 'ログ未選択';
        previewMeta.textContent = '';
        previewContent.textContent = '選択していたファイルが見つかりません。';
      }

      function renderList() {
        var visible = visibleFiles();
        listBody.textContent = '';
        visible.forEach(function (file) {
          var row = document.createElement('tr');
          row.tabIndex = 0;
          if (file.path === selectedPath) row.className = 'selected';
          cell(row, file.path, 'file-path');
          cell(row, formatDate(file.modified), 'nowrap');
          cell(row, formatSize(file.size), 'nowrap size');
          row.onclick = function () { selectFile(file); };
          row.onkeydown = function (event) {
            if (event.key === 'Enter' || event.key === ' ' || event.keyCode === 13 || event.keyCode === 32) {
              event.preventDefault();
              selectFile(file);
            }
          };
          listBody.appendChild(row);
        });
        status.textContent = visible.length + ' / ' + files.length + ' 件';
      }

      function loadList() {
        status.textContent = '読み込み中...';
        listBody.textContent = '';
        DevDashboard.api('logs', 'list', {}, function (data) {
          files = data.files || [];
          if (!data.rootExists) {
            status.textContent = 'ログフォルダが見つかりません: ' + data.root;
            return;
          }
          renderList();
          refreshSelectedFile();
          if (data.truncated) {
            status.textContent += '（maxFilesに達したため一部省略）';
          }
        }, function (message) {
          status.textContent = message;
        });
      }

      filterInput.oninput = renderList;
      sortSelect.onchange = renderList;
      reloadButton.onclick = loadList;
      loadList();
    }
  });
}());
