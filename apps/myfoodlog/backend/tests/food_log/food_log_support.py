"""Helpers for the food-log tests (fixtures live in conftest.py)."""
from __future__ import annotations

import io
import uuid
from dataclasses import dataclass, field

from httpx import AsyncClient
from PIL import Image
from PIL.PngImagePlugin import PngInfo
from pillow_heif import register_heif_opener

from app.models.user.user import User

PASSWORD = "operator-password-12345"
ARRIVED = "2026-12-27T18:30:00Z"
LEFT = "2026-12-27T20:00:00Z"
GPS_LAT = 40.446
GPS_LNG = -79.982


@dataclass
class SignedIn:
    user: User
    headers: dict[str, str]


@dataclass
class FakeStorage:
    """An in-memory object store with the calls the app makes; ``signed`` records each URL it was asked to sign."""

    objects: dict[str, bytes] = field(default_factory=dict)
    content_types: dict[str, str] = field(default_factory=dict)
    signed: list[tuple[str, int]] = field(default_factory=list)
    fail_uploads: bool = False
    bucket: str = "fake-bucket"

    def upload_file(self, key: str, content: bytes, content_type: str) -> str:
        if self.fail_uploads:
            raise RuntimeError("storage down")
        self.objects[key] = content
        self.content_types[key] = content_type
        return key

    def download_file(self, key: str) -> bytes:
        return self.objects[key]

    def delete_file(self, key: str) -> None:
        self.objects.pop(key, None)

    def delete_files(self, keys: list[str]) -> list[str]:
        for key in keys:
            self.objects.pop(key, None)
        return []

    def list_keys(self, prefix: str) -> list[str]:
        return sorted(key for key in self.objects if key.startswith(prefix))

    def object_exists(self, key: str) -> bool:
        return key in self.objects

    def generate_presigned_url(self, key: str, expires_in_seconds: int, **_: object) -> str:
        self.signed.append((key, expires_in_seconds))
        return f"https://storage.test/{key}?expires={expires_in_seconds}"


def place_body(**overrides: object) -> dict[str, object]:
    body: dict[str, object] = {
        "client_id": str(uuid.uuid4()),
        "provider": "manual",
        "name": "Taco Corner",
        "address": "1 Main St",
        "cuisine": "mexican",
        "lat": 30.2672,
        "lng": -97.7431,
    }
    body.update(overrides)
    return body


def osm_place_body(ref: str = "node/42", **overrides: object) -> dict[str, object]:
    return place_body(provider="osm", provider_ref=ref, **overrides)


def visit_body(place_id: object, **overrides: object) -> dict[str, object]:
    body: dict[str, object] = {
        "client_id": str(uuid.uuid4()),
        "place_id": str(place_id),
        "visited_at": ARRIVED,
        "local_tz": "America/Chicago",
    }
    body.update(overrides)
    return body


def dish_body(visit_id: object, **overrides: object) -> dict[str, object]:
    body: dict[str, object] = {"client_id": str(uuid.uuid4()), "visit_id": str(visit_id), "name": "Al pastor taco"}
    body.update(overrides)
    return body


async def make_place(http: AsyncClient, who: SignedIn, **overrides: object) -> dict[str, object]:
    response = await http.post("/places", json=place_body(**overrides), headers=who.headers)
    assert response.status_code == 201, response.text
    return response.json()


async def make_visit(http: AsyncClient, who: SignedIn, place_id: object, **overrides: object) -> dict[str, object]:
    response = await http.post("/visits", json=visit_body(place_id, **overrides), headers=who.headers)
    assert response.status_code == 201, response.text
    return response.json()


async def make_dish(http: AsyncClient, who: SignedIn, visit_id: object, **overrides: object) -> dict[str, object]:
    response = await http.post("/dishes", json=dish_body(visit_id, **overrides), headers=who.headers)
    assert response.status_code == 201, response.text
    return response.json()


def _degrees(value: float) -> tuple[float, float, float]:
    whole = int(value)
    minutes = (value - whole) * 60
    return float(whole), float(int(minutes)), (minutes - int(minutes)) * 60


def jpeg_with_gps(size: tuple[int, int] = (2400, 1800)) -> bytes:
    """A JPEG that carries a GPS position, a camera make and an orientation tag in its EXIF."""
    image = Image.new("RGB", size, (200, 120, 40))
    exif = Image.Exif()
    exif[0x010F] = "TestCam"
    gps = exif.get_ifd(0x8825)
    gps[1] = "N"
    gps[2] = _degrees(GPS_LAT)
    gps[3] = "W"
    gps[4] = _degrees(abs(GPS_LNG))
    out = io.BytesIO()
    image.save(out, format="JPEG", exif=exif)
    return out.getvalue()


def png_bytes(size: tuple[int, int] = (300, 200)) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, (10, 90, 160)).save(out, format="PNG")
    return out.getvalue()


_XMP_PACKET = (
    b'<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">'
    b'<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
    b'<rdf:Description xmlns:exif="http://ns.adobe.com/exif/1.0/">'
    b"<exif:GPSLatitude>40,26.760N</exif:GPSLatitude><exif:GPSLongitude>79,58.920W</exif:GPSLongitude>"
    b"</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end='w'?>"
)
# What marks a metadata block in the bytes of an image file.
_METADATA_MARKERS = (b"Exif", b"xmpmeta", b"ns.adobe.com", b"Photoshop 3.0", b"8BIM", b"GPSLatitude", b"eXIf", b"iTXt")


def _gps_exif() -> Image.Exif:
    exif = Image.Exif()
    exif[0x010F] = "TestCam"
    gps = exif.get_ifd(0x8825)
    gps[1] = "N"
    gps[2] = _degrees(GPS_LAT)
    gps[3] = "W"
    gps[4] = _degrees(abs(GPS_LNG))
    return exif


def _jpeg_segment(marker: int, payload: bytes) -> bytes:
    return bytes([0xFF, marker]) + (len(payload) + 2).to_bytes(2, "big") + payload


def jpeg_with_xmp_and_iptc(size: tuple[int, int] = (400, 300)) -> bytes:
    """A JPEG with no EXIF at all, but an XMP packet holding a GPS position (APP1) and an IPTC block (APP13)."""
    plain = io.BytesIO()
    Image.new("RGB", size, (200, 120, 40)).save(plain, format="JPEG")
    body = plain.getvalue()
    iptc = b"Photoshop 3.0\x00" + b"8BIM\x04\x04\x00\x00\x00\x00\x00\x0c" + b"\x1c\x02\x5a\x00\x04Austin"
    segments = _jpeg_segment(0xE1, b"http://ns.adobe.com/xap/1.0/\x00" + _XMP_PACKET) + _jpeg_segment(0xED, iptc)
    return body[:2] + segments + body[2:]


def png_with_gps_and_xmp(size: tuple[int, int] = (300, 200)) -> bytes:
    """A PNG with an eXIf block holding GPS and an iTXt XMP packet."""
    info = PngInfo()
    info.add_itxt("XML:com.adobe.xmp", _XMP_PACKET.decode())
    out = io.BytesIO()
    Image.new("RGB", size, (10, 90, 160)).save(out, format="PNG", exif=_gps_exif(), pnginfo=info)
    return out.getvalue()


def heic_with_gps(size: tuple[int, int] = (400, 300)) -> bytes:
    """A HEIC photo whose EXIF holds GPS and which carries an XMP packet."""
    register_heif_opener()
    out = io.BytesIO()
    Image.new("RGB", size, (90, 160, 10)).save(out, format="HEIF", exif=_gps_exif().tobytes(), xmp=_XMP_PACKET)
    return out.getvalue()


def has_exif_or_gps(content: bytes) -> bool:
    """Whether the image still carries EXIF, GPS, XMP, IPTC or any other metadata block (any format, HEIC included)."""
    register_heif_opener()
    with Image.open(io.BytesIO(content)) as image:
        exif = image.getexif()
        if dict(exif) or exif.get_ifd(0x8825) or image.info.get("xmp") or image.info.get("XML:com.adobe.xmp"):
            return True
    return any(marker in content for marker in _METADATA_MARKERS)
