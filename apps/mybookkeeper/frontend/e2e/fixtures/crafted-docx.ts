/**
 * A minimal DOCX built in memory: bold text, a picture, a web link, and a link
 * whose target is a script URL.
 */
import JSZip from "jszip";

export const SCRIPT_LINK_TEXT = "Script link";
export const WEB_LINK_TEXT = "Web link";
export const WEB_LINK_URL = "https://example.com/terms";
export const BOLD_TEXT = "Bold clause";

/** A 1x1 transparent PNG. */
const PIXEL_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const RELATIONSHIP = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const RELATIONSHIPS_NS = "http://schemas.openxmlformats.org/package/2006/relationships";

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="png" ContentType="image/png"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

const PACKAGE_RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="${RELATIONSHIPS_NS}">
<Relationship Id="rId1" Type="${RELATIONSHIP}/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const DOCUMENT_RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="${RELATIONSHIPS_NS}">
<Relationship Id="rId2" Type="${RELATIONSHIP}/hyperlink" Target="javascript:void(0)" TargetMode="External"/>
<Relationship Id="rId3" Type="${RELATIONSHIP}/hyperlink" Target="${WEB_LINK_URL}" TargetMode="External"/>
<Relationship Id="rId4" Type="${RELATIONSHIP}/image" Target="media/pixel.png"/>
</Relationships>`;

const DOCUMENT = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${RELATIONSHIP}" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
<w:body>
<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${BOLD_TEXT}</w:t></w:r></w:p>
<w:p><w:hyperlink r:id="rId2"><w:r><w:t>${SCRIPT_LINK_TEXT}</w:t></w:r></w:hyperlink></w:p>
<w:p><w:hyperlink r:id="rId3"><w:r><w:t>${WEB_LINK_TEXT}</w:t></w:r></w:hyperlink></w:p>
<w:p><w:r><w:drawing><wp:inline><wp:docPr id="1" name="pixel" descr="pixel"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:blipFill><a:blip r:embed="rId4"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>
</w:body>
</w:document>`;

export async function buildCraftedDocx(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", CONTENT_TYPES);
  zip.file("_rels/.rels", PACKAGE_RELS);
  zip.file("word/_rels/document.xml.rels", DOCUMENT_RELS);
  zip.file("word/document.xml", DOCUMENT);
  zip.file("word/media/pixel.png", PIXEL_PNG, { base64: true });
  return zip.generateAsync({ type: "uint8array" });
}
