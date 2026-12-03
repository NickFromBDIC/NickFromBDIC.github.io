# Cardiac 4D

[Open the viewer](https://nickfrombdic.github.io/cardiac-4d/)

Six phase-resolved heart examples from the Duke PROMISE cohort. Each has 10 ECG-gated CT label maps at 10% intervals of the R–R cycle. The viewer uses WebGL 2. Rotation, zoom, phase stepping, clipping, tissue appearance and segmentation colors are available in English and Chinese.

## VR and desktop simulation

Choose **Enter VR** in a WebXR headset browser on HTTPS. Aim at the controls and use the trigger or pinch gesture to select. Rotate and Move work by dragging the heart. Hold it with both hands and spread them to zoom. Recenter restores the workspace in front of the viewer. The left panel controls the animation, tools, cases and layers. The right panel displays the linked native section and optional local CT.

Choose **VR simulator** without a headset. It uses Meta's [IWER](vendor/IWER-LICENSE.txt) 2.9.2 with a simulated Quest 3. The emulator loads only when requested. Use Stereo for a side-by-side view.

| Input | Action |
|---|---|
| Left drag, wheel, right drag | Use tool, zoom, look around |
| W A S D, Q E, R | Move, change height, recenter |
| 1 or 2, F | Select a hand, hold or release it for bimanual interaction |
| Space, left or right arrow | Play or pause, step through sampled phases |
| Ctrl+Z, Esc | Undo, return to the workstation |

The scalpel pauses playback for a reversible cut preview. Drag across the visible surface to remove a narrow volume. Cut width is adjustable. The preview remains in fixed model coordinates during playback and does not model tissue mechanics. Changing cases or leaving VR clears cuts. Source slices, measurements, and exported label maps are unaffected. No clinical or surgical validation is implied.

## Data and credit

Duke-Heart-4DLabelmaps. Dr. W. Paul Segars, Center for Virtual Imaging Trials, Duke University. Licensed under Creative Commons Attribution (CC BY), as specified in the [MONAI Physio data README](https://github.com/Project-MONAI/monai-physio/blob/main/data/Duke-Heart-4DLabelmaps/README.md). [Source archive](https://github.com/Project-MONAI/monai-physio/releases/download/2026.07.1/Duke-Heart-4DLabelmaps.zip).

Malin EJ, Ceritoglu C, Abadi E, Ratnanather JT, Samei E, Segars WP. Library of realistic 4D digital beating heart models based on patient CT data. Med Phys. 2025;52(7):e17945. [doi:10.1002/mp.17945](https://doi.org/10.1002/mp.17945).

Built-in cases pm0008, pm0021, pm0026, pm0004, pm0015 and pm0031 were selected on a common native grid per case and stacked after nearest-neighbor resampling to a fixed isotropic viewing grid. Original-grid volumes were computed before resampling. Tissue texture is simulated, and the outer shell is estimated. Unlabeled structures remain unavailable. No raw CT intensities, photographs or diagnoses are included. This is a research visualization.

## Source panel

The side panel uses the original unsmoothed Duke label grid at the nearest sampled phase. The files under cases ending in .native.gz contain losslessly encoded rows of the source labels. Each row stores a little-endian uint16 run count followed by that many uint16 entries, each equal to 16 times the starting x coordinate plus the label. Counts and runs are stored in phase, z, y order. Background precedes the first run. The case manifest records native dimensions, spacing and the location of the 3D origin within the native grid.

Choose axial, coronal or sagittal and scroll through the section, or use the slider. Cut 3D here sets the clipping plane at the displayed position. The panel also follows oblique 3D cuts. On a narrow screen it appears below the timeline.

The [Duke release](https://github.com/Project-MONAI/monai-physio/blob/main/data/Duke-Heart-4DLabelmaps/README.md) does not include the original CT intensities. For local HU readout and CT windowing, choose a matching 4D CT in HU in the import dialog as well as the labels. Use identical spatial grids, time order and phase counts from the same subject. Spatial geometry and frame counts are checked. Patient identity and timing must be verified by the user. Image intensities use NIfTI slope and intercept scaling. The overlay can be reduced to zero for a grayscale-only view.

## Local import and export

Import a de-identified 4D NIfTI-1 segmentation (.nii or .nii.gz) with an axis-aligned affine in mm, 2–30 equally spaced phases and at most 384 MiB uncompressed. The import dialog offers a sample file. Processing runs in a browser worker. Local files are kept in memory for the current page session. No server-side case storage is used.

Labels follow the [MONAI Simpleware mapping](https://github.com/Project-MONAI/monai-physio/blob/main/src/monai_physio/segment_heart_simpleware.py).

| Value | Structure |
|---|---|
| 0 | Background |
| 1, 2 | Left and right ventricular cavities |
| 3, 4 | Left and right atrial cavities |
| 5 | Myocardium |
| 6 | Estimated outer wall |
| 7, 8 | Aorta and pulmonary artery |
| 9, 10 | Right and left coronary segments |

The segmentation view isolates or combines existing labels. Export writes all phases of the selected labels and preserves their IDs. Built-in exports use resampled viewing grids. Local exports use the imported grid. Oblique display cuts do not modify exported voxels. The viewer does not infer labels from raw scans.
