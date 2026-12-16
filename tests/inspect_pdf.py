"""Optional PDF extraction check. Run with CROSSWEB_PROOF=1 on the Node PDF tests first."""
from pathlib import Path
import pymupdf

for name in ("a4", "blank", "solution", "answers", "manuscript", "cover"):
    doc = pymupdf.open(Path("private/pdf", name + ".pdf"))
    text = "\n".join(page.get_text() for page in doc)
    content = text + repr(doc.metadata)
    for value in ("SealedByline", "SealedNotes", "PrivateEmail", "PrivateReview", "FirstDraft"):
        assert value not in content, value
    if name in ("a4", "blank"):
        assert "Q" not in text and "EA" not in text
        assert "Café" in text
    if name in ("solution", "answers", "manuscript"):
        assert "Q" in text and "EA" in text
    if name == "cover":
        assert "Sunday" in text
    for page in doc:
        for x, y, right, bottom, *_ in page.get_text("words"):
            assert 0 <= x < right <= page.rect.width and 0 <= y < bottom <= page.rect.height
    print(name, len(doc), len(text), "characters")
