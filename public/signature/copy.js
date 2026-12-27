(function () {
  var table = document.getElementById('email-sig');
  var status = document.getElementById('copy-status');
  function selectTable() {
    var range = document.createRange();
    range.selectNode(table);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    return sel;
  }
  document.getElementById('copy-btn').addEventListener('click', function () {
    function fallback() {
      selectTable();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      status.textContent = ok
        ? 'Copied. Paste into Gmail → Settings → Signature.'
        : 'Select the table below, then press Ctrl+C.';
    }
    var html = table.outerHTML;
    if (navigator.clipboard && window.ClipboardItem) {
      navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([table.innerText], { type: 'text/plain' })
        })
      ]).then(function () {
        status.textContent = 'Copied. Paste into Gmail → Settings → Signature.';
      }).catch(fallback);
      return;
    }
    fallback();
  });
})();
