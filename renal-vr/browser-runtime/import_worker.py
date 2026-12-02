"""Convert one staged case. Run with the portable runtime or the local model environment."""
import gc
import os
import sys
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
try:
    from case_io import CaseError, PROJECT, basic_layers, read_crop, unpack, write_case
except ModuleNotFoundError:
    print("IMPORT_ERROR dependencies", flush=True)
    raise


def step(name):
    print("IMPORT_STEP " + name, flush=True)


def convert(source, dest, case_id, mode, side):
    step("checking")
    if mode == "prepared":
        args = unpack(source)
    else:
        roi, side = read_crop(next(source.glob("imaging.nii*")), next(source.glob("segmentation.nii*")), side)
        hu, truth, spacing, affine = roi
        if mode == "model":
            root = Path(os.environ.get("KITS23_WORKSPACE", PROJECT.parent))
            code = root/"analysis_reports/kits23_internal_volume/case_00002_model/code"
            sys.path.insert(0, str(code))
            import torch
            import infer_unest
            import infer_vessels
            from assemble import build_labels
            if not (truth == 1).any():
                raise CaseError("kidney")
            step("unest")
            infer_unest.main(lambda: roi, source)
            gc.collect()
            torch.cuda.empty_cache()
            step("vessels")
            infer_vessels.main(lambda: roi, source)
            labels, q = build_labels(hu, truth, spacing, source, side)
        else:
            labels, q = basic_layers(hu, truth)
        args = hu, labels, spacing, affine, side, q, mode
    step("writing")
    write_case(dest, case_id, *args)


if __name__ == "__main__":
    source, dest, case_id, mode, side = sys.argv[1:]
    try:
        convert(Path(source), Path(dest), case_id, mode, side)
    except CaseError as exc:
        print("IMPORT_ERROR " + str(exc), flush=True)
        sys.exit(1)
    except Exception:
        traceback.print_exc()
        print("IMPORT_ERROR " + ("modelFailed" if mode == "model" else "invalid"), flush=True)
        sys.exit(1)
