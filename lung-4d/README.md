# Lung 4D

[Open the workstation](https://nickfrombdic.github.io/lung-4d/) · [Data credits and license](DATA-NOTICES.txt)

Eleven TCIA 4D-Lung studies each contain ten sampled phases. The viewer loads only the selected case. Choose **One phase** for an original 512 × 512 CT phase or **Full cycle** for synchronized native slices during playback. These downloads are optional. A full cycle uses considerably more memory. The 3D view remains on a resampled grid. Native volumes are [pinned to a separate data commit](https://github.com/NickFromBDIC/NickFromBDIC.github.io/tree/8afde6a1b8133f36e98f3dade11716090b5e4edf).

Choose **Original** to step through sampled phases. **Smooth motion** estimates 120 positions per illustrative respiratory cycle. Slices, HU, volumes and mask exports use sampled phases. All masks, motion and tissue colors are estimates. No expert tumor masks are included. Research visualization only.

On a phone, drag to rotate, pinch to zoom and swipe the CT to browse slices. Tap a lobe to isolate it. Use **Cut 3D here** to link a section. Desktop users can select **VR simulator** without a headset. **Enter VR** requires a compatible WebXR browser. Imported NIfTI files stay in the browser.

This directory is the static application. The public data branch holds header-free, gzip-compressed little-endian int16 HU. Clone the main branch with --single-branch if only the web application is needed.
