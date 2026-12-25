/**
 * PGN Viewer - Google Docs editor add-on (server side).
 *
 * This file only READS the active document.  It never calls any method that
 * modifies the document (no insert/replace/set/append/etc.), so the PGN text in
 * the document is never touched.  All chess logic runs in the sidebar.
 *
 * Scopes needed (see appsscript.json):
 *   documents.currentonly        read the document this add-on runs in
 *   script.container.ui          show the menu and the sidebar
 */

var SIDEBAR_TITLE = 'PGN Viewer';

/** Adds the menu: Extensions > PGN Viewer (add-on) or the "PGN Viewer" menu (bound script). */
function onOpen(e) {
  var ui = DocumentApp.getUi();
  var menu;
  try {
    // Works when installed as an add-on (test deployment / published).
    menu = ui.createAddonMenu();
  } catch (err) {
    menu = ui.createMenu('PGN Viewer');
  }
  menu.addItem('Open PGN Viewer', 'showSidebar').addToUi();
}

function onInstall(e) { onOpen(e); }

function showSidebar() {
  var t = HtmlService.createTemplateFromFile('Sidebar');
  var html = t.evaluate().setTitle(SIDEBAR_TITLE);
  DocumentApp.getUi().showSidebar(html);
}

/** Used by Sidebar.html: <?!= include('Styles') ?> */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/* ------------------------------------------------------------------ */
/* Document access                                                     */
/* ------------------------------------------------------------------ */

/**
 * Returns everything the sidebar needs, in ONE call:
 * {
 *   text:      the whole body text, one line per paragraph / list item / table,
 *   cursor:    {offset} character offset of the cursor in `text`, or null,
 *   selection: {text, offset} the selected text and where it starts, or null,
 *   title:     document name
 * }
 * Offsets index into `text`, so the sidebar can find the game under the cursor
 * without any further server calls.
 */
function getDocumentContext() {
  var doc = DocumentApp.getActiveDocument();
  var body = doc.getBody();
  var n = body.getNumChildren();
  var texts = [], starts = [], pos = 0, i;
  for (i = 0; i < n; i++) {
    var t = childText_(body.getChild(i));
    starts.push(pos);
    texts.push(t);
    pos += t.length + 1; // +1 for the "\n" we join with
  }
  var ctx = { text: texts.join('\n'), cursor: null, selection: null, title: doc.getName() };

  var cursor = doc.getCursor();
  if (cursor) {
    var idx = topIndex_(cursor.getElement(), body);
    if (idx >= 0) {
      var off = starts[idx];
      var el = cursor.getElement();
      if (el.getType() === DocumentApp.ElementType.TEXT && el.getPreviousSibling() === null) {
        off += Math.min(Math.max(cursor.getOffset(), 0), texts[idx].length);
      }
      ctx.cursor = { offset: off };
    }
  }

  var sel = doc.getSelection();
  if (sel) {
    var parts = [], first = true, selOffset = null;
    var ranges = sel.getRangeElements();
    for (i = 0; i < ranges.length; i++) {
      var re = ranges[i], e = re.getElement(), piece = '', type = e.getType();
      if (type === DocumentApp.ElementType.TEXT) {
        var full = e.asText().getText();
        piece = re.isPartial() ? full.substring(re.getStartOffset(), re.getEndOffsetInclusive() + 1) : full;
      } else {
        piece = childText_(e);
      }
      var newPara = !(type === DocumentApp.ElementType.TEXT && e.getPreviousSibling() !== null);
      if (selOffset === null) {
        var ti = topIndex_(e, body);
        if (ti >= 0) {
          selOffset = starts[ti];
          if (type === DocumentApp.ElementType.TEXT && re.isPartial() && e.getPreviousSibling() === null) {
            selOffset += Math.min(re.getStartOffset(), texts[ti].length);
          }
        }
      }
      if (!first && newPara) parts.push('\n');
      parts.push(piece);
      first = false;
    }
    ctx.selection = { text: parts.join(''), offset: selOffset === null ? 0 : selOffset };
  }
  return ctx;
}

/** Text of a top-level body child (paragraph, list item, table...). Read-only. */
function childText_(el) {
  var T = DocumentApp.ElementType;
  try {
    switch (el.getType()) {
      case T.PARAGRAPH: return el.asParagraph().getText();
      case T.LIST_ITEM: return el.asListItem().getText();
      case T.TABLE: return el.asTable().getText();
      case T.TEXT: return el.asText().getText();
      default: return '';
    }
  } catch (err) {
    return '';
  }
}

/** Index of the body's top-level child that contains `el`, or -1 (header, footer, footnote...). */
function topIndex_(el, body) {
  try {
    while (el && el.getParent() && el.getParent().getType() !== DocumentApp.ElementType.BODY_SECTION) {
      el = el.getParent();
    }
    if (!el || !el.getParent()) return -1;
    return body.getChildIndex(el);
  } catch (err) {
    return -1;
  }
}
