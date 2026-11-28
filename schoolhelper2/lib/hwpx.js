/* =============================================================
   hwpx.js — 한글(HWPX) 문서 생성 라이브러리 (의존성 없음)
   원본: 학교 정보보안·개인정보보호 업무 도우미(염창중학교 김치완) lib/hwpx.js
   블록 모델 → OWPML XML → ZIP(무압축) → .hwpx
   블록 모델:
     { type:'title', text }                         — 가운데 굵은 제목
     { type:'p', text, align?, small?, bold? }       — 문단
     { type:'table', colWidths?, widthPct?, align?, rows:[[ {text, header?, colspan?, rowspan?, align?, height?} ]] }
   ============================================================= */
(function (root) {
  "use strict";

  // ---------------- ZIP (STORE, 무압축) ----------------
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(u8) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  const enc = new TextEncoder();

  function makeZip(files) {
    const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;
    const dosTime = 0;
    const chunks = [], central = [];
    let offset = 0;
    const u16 = v => [v & 0xFF, (v >> 8) & 0xFF];
    const u32 = v => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];

    for (const f of files) {
      const nameU8 = enc.encode(f.name);
      const data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const local = new Uint8Array([
        0x50, 0x4B, 0x03, 0x04, ...u16(20), ...u16(0x0800), ...u16(0),
        ...u16(dosTime), ...u16(dosDate), ...u32(crc),
        ...u32(data.length), ...u32(data.length),
        ...u16(nameU8.length), ...u16(0)
      ]);
      chunks.push(local, nameU8, data);
      central.push({ nameU8, crc, size: data.length, offset });
      offset += local.length + nameU8.length + data.length;
    }

    const cdStart = offset;
    for (const e of central) {
      const hdr = new Uint8Array([
        0x50, 0x4B, 0x01, 0x02, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0),
        ...u16(dosTime), ...u16(dosDate), ...u32(e.crc),
        ...u32(e.size), ...u32(e.size),
        ...u16(e.nameU8.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
        ...u32(0), ...u32(e.offset)
      ]);
      chunks.push(hdr, e.nameU8);
      offset += hdr.length + e.nameU8.length;
    }
    chunks.push(new Uint8Array([
      0x50, 0x4B, 0x05, 0x06, ...u16(0), ...u16(0),
      ...u16(central.length), ...u16(central.length),
      ...u32(offset - cdStart), ...u32(cdStart), ...u16(0)
    ]));

    let total = 0;
    chunks.forEach(c => total += c.length);
    const out = new Uint8Array(total);
    let pos = 0;
    chunks.forEach(c => { out.set(c, pos); pos += c.length; });
    return out;
  }

  // ---------------- 공통 ----------------
  function xesc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  const NS = 'xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"';
  const XMLDECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>';

  const PORTRAIT = { width: 59528, height: 84188, left: 8504, right: 8504, top: 5668, bottom: 4252, headfoot: 4252, landscape: "WIDELY" };
  const LANDSCAPE = { width: 84188, height: 59528, left: 5668, right: 5668, top: 3402, bottom: 2835, headfoot: 2268, landscape: "WIDELY" };
  let PAGE = PORTRAIT;
  let CONTENT_WIDTH = PAGE.width - PAGE.left - PAGE.right;
  const ALIGN_PARA = { left: 0, justify: 0, center: 1, right: 2 };

  // ---------------- header.xml ----------------
  function buildHeader() {
    const langs = ["HANGUL", "LATIN", "HANJA", "JAPANESE", "OTHER", "SYMBOL", "USER"];
    const fontfaces = langs.map(l =>
      `<hh:fontface lang="${l}" fontCnt="1"><hh:font id="0" face="함초롬바탕" type="TTF" isEmbedded="0"><hh:typeInfo familyType="FCAT_GOTHIC" weight="6" proportion="0" contrast="0" strokeVariation="1" armStyle="1" letterform="1" midline="1" xHeight="1"/></hh:font></hh:fontface>`).join("");

    const bfNone = '<hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>';
    const side = (t, w) => ["left", "right", "top", "bottom"].map(s => `<hh:${s}Border type="${t}" width="${w}" color="#000000"/>`).join("");
    const borderFills =
      `<hh:borderFill id="1" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">${bfNone}${side("NONE", "0.1 mm")}<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/></hh:borderFill>` +
      `<hh:borderFill id="2" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">${bfNone}${side("SOLID", "0.12 mm")}<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/></hh:borderFill>` +
      `<hh:borderFill id="3" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">${bfNone}${side("SOLID", "0.12 mm")}<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/><hc:fillBrush><hc:winBrush faceColor="#F1F5F9" hatchColor="#000000" alpha="0"/></hc:fillBrush></hh:borderFill>`;

    function charPr(id, height, color, bold) {
      return `<hh:charPr id="${id}" height="${height}" textColor="${color}" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1"><hh:fontRef hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/><hh:ratio hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/><hh:spacing hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/><hh:relSz hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/><hh:offset hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>${bold ? "<hh:bold/>" : ""}<hh:underline type="NONE" shape="SOLID" color="#000000"/><hh:strikeout shape="NONE" color="#000000"/><hh:outline type="NONE"/><hh:shadow type="NONE" color="#C0C0C0" offsetX="10" offsetY="10"/></hh:charPr>`;
    }
    const charProperties = charPr(0, 1000, "#000000", false) + charPr(1, 1000, "#000000", true) +
      charPr(2, 1400, "#000000", true) + charPr(3, 800, "#595959", false);

    function paraPr(id, horizontal, spacing) {
      return `<hh:paraPr id="${id}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0"><hh:align horizontal="${horizontal}" vertical="BASELINE"/><hh:heading type="NONE" idRef="0" level="0"/><hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="KEEP_WORD" widowOrphan="0" keepWithNext="0" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/><hh:autoSpacing eAsianEng="0" eAsianNum="0"/><hh:margin><hc:intent value="0" unit="HWPUNIT"/><hc:left value="0" unit="HWPUNIT"/><hc:right value="0" unit="HWPUNIT"/><hc:prev value="0" unit="HWPUNIT"/><hc:next value="0" unit="HWPUNIT"/></hh:margin><hh:lineSpacing type="PERCENT" value="${spacing}" unit="HWPUNIT"/><hh:border borderFillIDRef="1" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/></hh:paraPr>`;
    }
    const paraProperties = paraPr(0, "JUSTIFY", 160) + paraPr(1, "CENTER", 160) + paraPr(2, "RIGHT", 160) +
      paraPr(3, "JUSTIFY", 130) + paraPr(4, "CENTER", 130);

    return XMLDECL +
      `<hh:head ${NS} version="1.5" secCnt="1"><hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/><hh:refList>` +
      `<hh:fontfaces itemCnt="7">${fontfaces}</hh:fontfaces>` +
      `<hh:borderFills itemCnt="3">${borderFills}</hh:borderFills>` +
      `<hh:charProperties itemCnt="4">${charProperties}</hh:charProperties>` +
      `<hh:tabProperties itemCnt="1"><hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/></hh:tabProperties>` +
      `<hh:paraProperties itemCnt="5">${paraProperties}</hh:paraProperties>` +
      `<hh:styles itemCnt="1"><hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/></hh:styles>` +
      `</hh:refList></hh:head>`;
  }

  // ---------------- section0.xml ----------------
  function secPrRun() {
    const notePr = (tag, len, type, between, below, above, place) =>
      `<hp:${tag}><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/><hp:noteLine length="${len}" type="${type}" width="0.12 mm" color="#000000"/><hp:noteSpacing betweenNotes="${between}" belowLine="${below}" aboveLine="${above}"/><hp:numbering type="CONTINUOUS" newNum="1"/><hp:placement place="${place}" beneathText="0"/></hp:${tag}>`;
    const pbf = t => `<hp:pageBorderFill type="${t}" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="1417" right="1417" top="1417" bottom="1417"/></hp:pageBorderFill>`;
    return `<hp:run charPrIDRef="0"><hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="0" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0"><hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/><hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/><hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/><hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/><hp:pagePr landscape="${PAGE.landscape}" width="${PAGE.width}" height="${PAGE.height}" gutterType="LEFT_ONLY"><hp:margin header="${PAGE.headfoot}" footer="${PAGE.headfoot}" gutter="0" left="${PAGE.left}" right="${PAGE.right}" top="${PAGE.top}" bottom="${PAGE.bottom}"/></hp:pagePr>${notePr("footNotePr", -1, "SOLID", 284, 568, 852, "EACH_COLUMN")}${notePr("endNotePr", 0, "NONE", 0, 576, 864, "END_OF_DOCUMENT")}${pbf("BOTH")}${pbf("EVEN")}${pbf("ODD")}</hp:secPr><hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/></hp:ctrl></hp:run>`;
  }

  function textPara(text, opt) {
    opt = opt || {};
    let paraId = ALIGN_PARA[opt.align || "left"] || 0;
    if (opt.compact) paraId = opt.align === "center" ? 4 : (opt.align === "right" ? 2 : 3);
    const charId = opt.charPr != null ? opt.charPr : (opt.small ? 3 : (opt.bold ? 1 : 0));
    const runs = String(text || "") === ""
      ? `<hp:run charPrIDRef="${charId}"/>`
      : `<hp:run charPrIDRef="${charId}"><hp:t>${xesc(text)}</hp:t></hp:run>`;
    return `<hp:p id="2147483648" paraPrIDRef="${paraId}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">${runs}</hp:p>`;
  }

  let tblCounter = 1000001;

  function tablePara(block) {
    const ratios = block.colWidths && block.colWidths.length ? block.colWidths : (block.rows[0] || []).map(() => 1);
    const colCnt = ratios.length;
    const tblWidth = Math.round(CONTENT_WIDTH * (block.widthPct || 100) / 100);
    const sum = ratios.reduce((a, b) => a + b, 0);
    const colW = ratios.map(r => Math.round(tblWidth * r / sum));
    const rowCnt = block.rows.length;
    const grid = Array.from({ length: rowCnt }, () => new Array(colCnt).fill(false));
    const rowHeights = block.rows.map(cells => Math.max(...cells.map(c => c.height || 0), 0) || 1400);

    let trs = "";
    block.rows.forEach((cells, r) => {
      let tcs = "", col = 0;
      cells.forEach(cell => {
        while (col < colCnt && grid[r][col]) col++;
        if (col >= colCnt) return;
        const cs = Math.min(cell.colspan || 1, colCnt - col), rs = cell.rowspan || 1;
        for (let rr = r; rr < Math.min(r + rs, rowCnt); rr++)
          for (let cc = col; cc < col + cs; cc++) grid[rr][cc] = true;
        let w = 0;
        for (let cc = col; cc < col + cs; cc++) w += colW[cc];
        let hgt = 0;
        for (let rr = r; rr < Math.min(r + rs, rowCnt); rr++) hgt += rowHeights[rr];
        const bf = cell.header ? 3 : 2;
        const paras = String(cell.text == null ? "" : cell.text).split("\n").map(ln => textPara(ln, {
          align: cell.align || (cell.header ? "center" : "left"), bold: !!cell.header, compact: true
        })).join("");
        tcs += `<hp:tc name="" header="0" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="${bf}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${paras}</hp:subList><hp:cellAddr colAddr="${col}" rowAddr="${r}"/><hp:cellSpan colSpan="${cs}" rowSpan="${rs}"/><hp:cellSz width="${w}" height="${hgt}"/><hp:cellMargin left="510" right="510" top="141" bottom="141"/></hp:tc>`;
        col += cs;
      });
      trs += `<hp:tr>${tcs}</hp:tr>`;
    });

    const tblHeight = rowHeights.reduce((a, b) => a + b, 0);
    const paraId = ALIGN_PARA[block.align || "left"] || 0;
    const tbl = `<hp:tbl id="${tblCounter++}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rowCnt}" colCnt="${colCnt}" cellSpacing="0" borderFillIDRef="2" noAdjust="0"><hp:sz width="${tblWidth}" widthRelTo="ABSOLUTE" height="${tblHeight}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="140" right="140" top="140" bottom="140"/><hp:inMargin left="510" right="510" top="141" bottom="141"/>${trs}</hp:tbl>`;
    return `<hp:p id="2147483648" paraPrIDRef="${paraId}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0">${tbl}</hp:run></hp:p>`;
  }

  function buildSection(blocks) {
    const paras = [];
    blocks.forEach(b => {
      if (b.type === "title") {
        paras.push(textPara(b.text, { align: "center", charPr: 2 }));
        paras.push(textPara("", { small: true }));
      } else if (b.type === "table") {
        paras.push(tablePara(b));
      } else {
        paras.push(textPara(b.text, b));
      }
    });
    if (!paras.length) paras.push(textPara("", {}));
    // secPr(페이지 설정)는 첫 문단 안에 넣는다 (빈 문단이 한 줄을 차지하지 않도록)
    paras[0] = paras[0].replace(/(<hp:p[^>]*>)/, "$1" + secPrRun());
    return XMLDECL + `<hs:sec ${NS}>` + paras.join("") + `</hs:sec>`;
  }

  // ---------------- 패키지 파일들 ----------------
  function buildContentHpf(title) {
    return XMLDECL + `<opf:package ${NS} version="" unique-identifier="" id=""><opf:metadata><opf:title>${xesc(title)}</opf:title><opf:language>ko</opf:language><opf:meta name="creator" content="text">업무도우미</opf:meta></opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/><opf:item id="settings" href="settings.xml" media-type="application/xml"/></opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>`;
  }

  const VERSION_XML = XMLDECL + '<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="1" buildNumber="0" os="1" xmlVersion="1.5" application="Hancom Office Hangul" appVersion="12, 0, 0, 4426 WIN32LEWindows_10"/>';
  const SETTINGS_XML = XMLDECL + '<ha:HWPApplicationSetting xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"><ha:CaretPosition listIDRef="0" paraIDRef="0" pos="0"/></ha:HWPApplicationSetting>';
  const CONTAINER_XML = XMLDECL + '<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/><ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/><ocf:rootfile full-path="META-INF/container.rdf" media-type="application/rdf+xml"/></ocf:rootfiles></ocf:container>';
  const MANIFEST_XML = XMLDECL + '<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>';
  const rdfPart = (f, kind) => `<rdf:Description rdf:about=""><ns0:hasPart xmlns:ns0="http://www.hancom.co.kr/hwpml/2016/meta/pkg#" rdf:resource="${f}"/></rdf:Description><rdf:Description rdf:about="${f}"><rdf:type rdf:resource="http://www.hancom.co.kr/hwpml/2016/meta/pkg#${kind}"/></rdf:Description>`;
  const CONTAINER_RDF = XMLDECL + '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    rdfPart("Contents/header.xml", "HeaderFile") + rdfPart("Contents/section0.xml", "SectionFile") +
    '<rdf:Description rdf:about=""><rdf:type rdf:resource="http://www.hancom.co.kr/hwpml/2016/meta/pkg#Document"/></rdf:Description></rdf:RDF>';

  function modelToPlainText(blocks) {
    const out = [];
    blocks.forEach(b => {
      if (b.type === "table") b.rows.forEach(r => out.push(r.map(c => String(c.text == null ? "" : c.text).replace(/\n/g, " ")).join(" | ")));
      else out.push(String(b.text == null ? "" : b.text));
    });
    return out.join("\r\n");
  }

  // ---------------- 공개 API ----------------
  function buildHwpx(blocks, title, opts) {
    PAGE = opts && opts.landscape ? LANDSCAPE : PORTRAIT;
    CONTENT_WIDTH = PAGE.width - PAGE.left - PAGE.right;
    return makeZip([
      { name: "mimetype", data: "application/hwp+zip" },
      { name: "version.xml", data: VERSION_XML },
      { name: "META-INF/manifest.xml", data: MANIFEST_XML },
      { name: "META-INF/container.xml", data: CONTAINER_XML },
      { name: "META-INF/container.rdf", data: CONTAINER_RDF },
      { name: "Contents/content.hpf", data: buildContentHpf(title || "문서") },
      { name: "Contents/header.xml", data: buildHeader() },
      { name: "Contents/section0.xml", data: buildSection(blocks) },
      { name: "Preview/PrvText.txt", data: modelToPlainText(blocks) },
      { name: "settings.xml", data: SETTINGS_XML }
    ]);
  }

  function hesc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
  }

  function modelToHtml(blocks) {
    let html = "";
    blocks.forEach(b => {
      if (b.type === "title") html += `<h4 class="doc-title">${hesc(b.text)}</h4>`;
      else if (b.type === "table") {
        html += `<table>`;
        b.rows.forEach(cells => {
          html += "<tr>" + cells.map(c => {
            const tag = c.header ? "th" : "td";
            const span = (c.colspan ? ` colspan="${c.colspan}"` : "") + (c.rowspan ? ` rowspan="${c.rowspan}"` : "");
            return `<${tag}${span}>${hesc(c.text)}</${tag}>`;
          }).join("") + "</tr>";
        });
        html += "</table>";
      } else {
        const cls = [b.small ? "small" : "", b.bold ? "bold" : "", b.align ? "a-" + b.align : ""].filter(Boolean).join(" ");
        html += `<p${cls ? ` class="${cls}"` : ""}>${hesc(b.text)}</p>`;
      }
    });
    return html;
  }

  root.HWPX = { buildHwpx, modelToHtml, modelToPlainText };
})(typeof window !== "undefined" ? window : globalThis);
