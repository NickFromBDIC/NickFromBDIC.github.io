"""Read aligned KiTS volumes and write the viewer's native-grid case format."""
import gzip
import hashlib
import json
import math
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
if Path(sys.executable).resolve().parent == PROJECT / "runtime":
    sys.path.insert(0, str(PROJECT / "runtime/imaging"))

import nibabel as nib
import numpy as np
from PIL import Image

MAX_SOURCE = 512 * 512 * 1600
MAX_CROP = 48_000_000
FORMAT = "little-endian int16 HU followed by uint8 label, x fastest, native RAS"
LAYERS = (
    ("肾皮质", "Renal cortex", "肾内部", "#db9c79"),
    ("肾髓质", "Renal medulla", "肾内部", "#5eb5a6"),
    ("肾盂肾盏候选", "Pelvicalyceal system (candidate)", "肾内部", "#edcf72"),
    ("肾动脉候选", "Visible renal artery (candidate)", "增强血管", "#df594e"),
    ("肾静脉候选", "Visible renal vein (candidate)", "增强血管", "#5596e5"),
    ("低 HU", "Tumor - low HU", "瘤内衰减", "#7b5797"),
    ("中 HU", "Tumor - middle HU", "瘤内衰减", "#b581be"),
    ("高 HU", "Tumor - high HU", "瘤内衰减", "#f1bddb"),
    ("囊肿", "Renal cyst (KiTS23)", "其他 KiTS23 区域", "#a2b876"),
    ("未定肾组织", "Kidney - unassigned", "其他 KiTS23 区域", "#9ca8a7"),
)


class CaseError(ValueError):
    """Short error code shared with the import dialog."""


def check_grid(shape, affine, limit):
    if len(shape) != 3 or any(type(n) is not int or n < 1 for n in shape):
        raise CaseError("geometry")
    if math.prod(shape) > limit:
        raise CaseError("size")
    if affine.shape != (4, 4) or not np.isfinite(affine).all():
        raise CaseError("geometry")
    spacing = nib.affines.voxel_sizes(affine)
    if (np.any(spacing <= 0) or not np.allclose(affine[3], [0, 0, 0, 1])
            or not np.allclose(affine[:3, :3], np.diag(spacing), rtol=0, atol=1e-4)):
        raise CaseError("geometry")
    return spacing


def read_crop(image_path, label_path, side="auto"):
    originals = [nib.load(str(path)) for path in (image_path, label_path)]
    for vol in originals:
        if not isinstance(vol, (nib.Nifti1Image, nib.Nifti2Image)) or len(vol.shape) != 3:
            raise CaseError("geometry")
        if (vol.header.get_xyzt_units()[0] not in ("unknown", "mm")
                or not (int(vol.header["sform_code"]) or int(vol.header["qform_code"]))):
            raise CaseError("geometry")
        if math.prod(vol.shape) > MAX_SOURCE:
            raise CaseError("size")
    image, reference = (nib.as_closest_canonical(vol) for vol in originals)
    spacing = check_grid(image.shape, image.affine, MAX_SOURCE)
    if image.shape != reference.shape or not np.allclose(image.affine, reference.affine, rtol=0, atol=1e-4):
        raise CaseError("mismatch")
    raw = np.asarray(reference.dataobj)
    if not np.isin(raw, [0, 1, 2, 3]).all():
        raise CaseError("labels")
    mid = raw.shape[0] // 2
    has_left, has_right = np.any(raw[:mid] == 2), np.any(raw[mid:] == 2)
    if side == "auto":
        if has_left and has_right:
            raise CaseError("bilateral")
        side = "left" if has_left else "right"
    if not (has_left if side == "left" else has_right):
        raise CaseError("noTumor")
    own = np.array(raw, dtype=np.uint8, copy=True)
    if side == "left":
        own[mid:] = 0
    else:
        own[:mid] = 0
    bounds = np.nonzero(own)
    pad_lo = [18 if side == "left" else 37, 19, 17]
    pad_hi = [37 if side == "left" else 18, 19, 17]
    low = np.maximum(0, [a.min() for a in bounds] - np.ceil(pad_lo / spacing).astype(int))
    high = np.minimum(raw.shape, [a.max() + 1 for a in bounds] + np.ceil(pad_hi / spacing).astype(int))
    if math.prod(int(x) for x in high-low) > MAX_CROP:
        raise CaseError("size")
    region = tuple(slice(a, b) for a, b in zip(low, high))
    native = np.asarray(image.dataobj[region])
    hu = np.ascontiguousarray(native, dtype="<i2")
    if not np.array_equal(hu, native):
        raise CaseError("hu")
    return (hu, own[region].copy(), spacing, reference.slicer[region].affine), side


def basic_layers(hu, truth):
    layers = np.zeros(truth.shape, dtype=np.uint8)
    layers[truth == 1] = 10
    layers[truth == 3] = 9
    tumor = truth == 2
    lo, hi = np.quantile(hu[tumor], [1/3, 2/3])
    layers[tumor] = 6 + (hu[tumor] > lo).astype(np.uint8) + (hu[tumor] > hi).astype(np.uint8)
    return layers, (float(lo), float(hi))


def unpack(source):
    meta = json.loads((source / "meta.json").read_text(encoding="utf-8-sig"))
    shape = meta["shape"]
    affine = np.asarray(meta["affineRAS"], dtype=float)
    spacing = check_grid(shape, affine, MAX_CROP)
    if meta["side"] not in ("left", "right") or not np.allclose(spacing, meta["spacing"]):
        raise CaseError("geometry")
    n = math.prod(shape)
    with gzip.open(source / "volume.bin.gz", "rb") as stream:
        payload = stream.read(n * 3 + 1)
    if len(payload) != n * 3 or hashlib.sha256(payload).hexdigest() != meta["sha256"]:
        raise CaseError("checksum")
    hu = np.frombuffer(payload, "<i2", n).reshape(shape, order="F")
    labels = np.frombuffer(payload, "u1", n, n * 2).reshape(shape, order="F")
    tumor = (labels >= 6) & (labels <= 8)
    if labels.max() > 10 or not np.any(tumor):
        raise CaseError("labels")
    q = np.quantile(hu[tumor], [1/3, 2/3])
    bins = 6 + (hu[tumor] > q[0]).astype(np.uint8) + (hu[tumor] > q[1]).astype(np.uint8)
    if not np.allclose(q, meta["thresholds"]) or not np.array_equal(labels[tumor], bins):
        raise CaseError("labels")
    detail = "basic" if meta.get("detail") == "basic" and not np.isin(labels, range(1, 6)).any() else "prepared"
    return hu, labels, spacing, affine, meta["side"], q, detail


def write_case(dest, case_id, hu, labels, spacing, affine, side, q, detail):
    dest.mkdir(parents=True, exist_ok=True)
    tumor = (labels >= 6) & (labels <= 8)
    center = [int(np.rint(a.mean())) for a in np.nonzero(tumor)]
    def focus(mask):
        coords = np.nonzero(mask)
        return [float((a.min()+a.max())/2) for a in coords] if coords[0].size else center

    ml = float(np.prod(spacing)) / 1000
    layers = []
    for idx, (name, english, group, color) in enumerate(LAYERS, start=1):
        row = dict(id=idx, name=name, english=english, group=group, color=color)
        if idx in (6, 7, 8):
            row["name"] = (f"低 HU　≤ {q[0]:g}", f"中 HU　{math.floor(q[0])+1}–{math.floor(q[1])}",
                           f"高 HU　> {q[1]:g}")[idx-6]
        if idx == 10 and detail == "basic":
            row.update(name="肾组织（KiTS23）", english="Kidney tissue (KiTS23)")
        mask = labels == idx
        coords = np.nonzero(mask)
        n = len(coords[0])
        row.update(voxels=n, ml=n*ml, box=[[int(a.min()), int(a.max())] for a in coords] if n else None,
                   HU_P10_median_P90=np.percentile(hu[mask], [10, 50, 90]).tolist() if n else [])
        layers.append(row)
    digest = hashlib.sha256()
    with gzip.GzipFile(str(dest/"volume.bin.gz"), "wb", compresslevel=5, mtime=0) as out:
        for arr, dtype in ((hu, "<i2"), (labels, "u1")):
            data = arr.astype(dtype, copy=False).tobytes(order="F")
            digest.update(data)
            out.write(data)
    meta = dict(id=case_id, side=side, shape=list(hu.shape), spacing=spacing.tolist(), affineRAS=affine.tolist(),
                tumorCenter=center, focus=focus(labels > 0), vesselFocus=focus(np.isin(labels, [4, 5])),
                thresholds=list(q), tumorMl=round(int(tumor.sum())*ml, 2), layers=layers,
                sha256=digest.hexdigest(), format=FORMAT, detail=detail)
    (dest/"meta.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    cor = hu[:, center[1], :].T[::-1, ::-1].astype(float)
    gray = np.clip((cor+50)*255/300, 0, 255).astype("u1")
    rgb = np.repeat(gray[:, :, None], 3, axis=2)
    mask = tumor[:, center[1], :].T[::-1, ::-1]
    inside = np.zeros_like(mask)
    inside[1:-1, 1:-1] = mask[1:-1, :-2] & mask[1:-1, 2:] & mask[:-2, 1:-1] & mask[2:, 1:-1]
    rgb[mask & ~inside] = [244, 183, 127]
    width = max(1, min(600, round(150*hu.shape[0]*spacing[0]/(hu.shape[2]*spacing[2]))))
    Image.fromarray(rgb).resize((width, 150), Image.Resampling.BILINEAR).save(dest/"coronal.png")
