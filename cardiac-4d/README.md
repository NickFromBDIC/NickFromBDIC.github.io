# Cardiac 4D

[Open the viewer](https://nickfrombdic.github.io/cardiac-4d/)

Nine studies are available in English and Chinese. Pick a study at the top. The viewer loads that study on demand. It requires WebGL 2. All processing of imported files stays in the browser.

## Phone controls

Drag to rotate and pinch to zoom. Switch between Playback, Slices, Layers and Cut below the model or on its right in landscape. Swipe vertically on the slice image to browse planes. Tap to read HU when CT data are present. Scroll the controls under the slice to connect the 3D cut to the displayed plane. Cutting is off by default.

## Motion playback

Eight cyclic studies offer Original and Smooth motion. Smooth motion uses 120 display steps per illustrated cycle. The intermediate 3D views are estimates from symmetric multiscale registration of adjacent volumes, including the last-to-first pair. The two CT studies use CT and labels, and the six Duke studies use labels alone. CT blending limits the effect of the warp where the two aligned intensities disagree. Source slices, probe HU, LV volume values and exports use original sampled phases. Timing does not indicate a measured heart rate. Boundaries may be blurred or displaced. Switch to Original to inspect sampled phases. Perfusion remains a 26-frame noncyclic sequence.

## CT samples

| Study | Frames | What is displayed |
| --- | ---: | --- |
| Coronary CT, CTCardioSeq | 10 | Downsampled 3D Slicer cine CT. The source panel preserves sample voxel values. |
| Perfusion CT, CTPCardioSeq | 26 | Contrast passage over time. Frame order does not describe a heartbeat. |
| SlicerHeart, Jolley Lab at CHOP | 20 | Distinct gated phases, excluding the repeated endpoint. A 1.5 mm preview loads first. Use Load native slices for the lossless cardiac crop, about 295 MB, on a device with enough memory. |

See the [3D Slicer sample manifest](https://github.com/Slicer/Slicer/blob/main/Modules/Scripted/SampleData/SampleData.py) and the [SlicerHeart testing release](https://github.com/SlicerHeart/SlicerHeart/releases/tag/TestingData). The CT displays are modified examples with limited anatomical coverage. Segmentation was generated with [TotalSegmentator v1](https://github.com/wasserth/TotalSegmentator/tree/v1.5.7), tasks 251 and 253. Timing is illustrative. No clinical review, diagnostic use or surgical planning. See [data notices and license terms](DATA-NOTICES.txt).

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

## Six Duke studies and credit

Duke-Heart-4DLabelmaps. Dr. W. Paul Segars, Center for Virtual Imaging Trials, Duke University. Licensed under Creative Commons Attribution (CC BY), as specified in the [MONAI Physio data README](https://github.com/Project-MONAI/monai-physio/blob/main/data/Duke-Heart-4DLabelmaps/README.md). [Source archive](https://github.com/Project-MONAI/monai-physio/releases/download/2026.07.1/Duke-Heart-4DLabelmaps.zip).

Malin EJ, Ceritoglu C, Abadi E, Ratnanather JT, Samei E, Segars WP. Library of realistic 4D digital beating heart models based on patient CT data. Med Phys. 2025;52(7):e17945. [doi:10.1002/mp.17945](https://doi.org/10.1002/mp.17945).

Built-in cases pm0008, pm0021, pm0026, pm0004, pm0015 and pm0031 were selected on a common native grid per case and stacked after nearest-neighbor resampling to a fixed isotropic viewing grid. Original-grid volumes were computed before resampling. Tissue texture is simulated, and the outer shell is estimated. Unlabeled structures remain unavailable. These six studies have no CT intensities, photographs or diagnoses. This is a research visualization.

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


Cardiac 4D | Modified sample data and notices

CTCardioSeq and CTPCardioSeq come from the 3D Slicer Sample Data module.
https://github.com/Slicer/Slicer/blob/main/Modules/Scripted/SampleData/SampleData.py
https://github.com/Slicer/SlicerDataStore
TruncalValve_4DCT is a SlicerHeart testing sample provided by Jolley Lab,
Children's Hospital of Philadelphia. The repeated last frame is omitted.
https://github.com/SlicerHeart/SlicerHeart/releases/tag/TestingData
https://github.com/Project-MONAI/monai-physio/tree/main/data/Slicer-Heart-CT

These are modified research visualizations. The viewer uses cropped or
resampled CT volumes and automatic masks from TotalSegmentator v1.
The outputs are not clinically validated. No endorsement is implied.
Users must obtain any additional third-party permissions that apply to
their own use. See also README.md for the Duke data and separate credits.

All or portions of this licensed product (such portions are the "Software") have been obtained under license from The Brigham and Women's Hospital, Inc. and are subject to the following terms and conditions:

For more information, please see:

                      https://www.slicer.org

The 3D Slicer license below is a BSD style license, with extensions
to cover contributions and other issues specific to 3D Slicer.


3D Slicer Contribution and Software License Agreement ("Agreement")
Version 1.0 (December 20, 2005)

This Agreement covers contributions to and downloads from the 3D
Slicer project ("Slicer") maintained by The Brigham and Women's
Hospital, Inc. ("Brigham"). Part A of this Agreement applies to
contributions of software and/or data to Slicer (including making
revisions of or additions to code and/or data already in Slicer). Part
B of this Agreement applies to downloads of software and/or data from
Slicer. Part C of this Agreement applies to all transactions with
Slicer. If you distribute Software (as defined below) downloaded from
Slicer, all of the paragraphs of Part B of this Agreement must be
included with and apply to such Software.

Your contribution of software and/or data to Slicer (including prior
to the date of the first publication of this Agreement, each a
"Contribution") and/or downloading, copying, modifying, displaying,
distributing or use of any software and/or data from Slicer
(collectively, the "Software") constitutes acceptance of all of the
terms and conditions of this Agreement. If you do not agree to such
terms and conditions, you have no right to contribute your
Contribution, or to download, copy, modify, display, distribute or use
the Software.

PART A. CONTRIBUTION AGREEMENT - License to Brigham with Right to
Sublicense ("Contribution Agreement").

1. As used in this Contribution Agreement, "you" means the individual
   contributing the Contribution to Slicer and the institution or
   entity which employs or is otherwise affiliated with such
   individual in connection with such Contribution.

2. This Contribution Agreement applies to all Contributions made to
   Slicer, including without limitation Contributions made prior to
   the date of first publication of this Agreement. If at any time you
   make a Contribution to Slicer, you represent that (i) you are
   legally authorized and entitled to make such Contribution and to
   grant all licenses granted in this Contribution Agreement with
   respect to such Contribution; (ii) if your Contribution includes
   any patient data, all such data is de-identified in accordance with
   U.S. confidentiality and security laws and requirements, including
   but not limited to the Health Insurance Portability and
   Accountability Act (HIPAA) and its regulations, and your disclosure
   of such data for the purposes contemplated by this Agreement is
   properly authorized and in compliance with all applicable laws and
   regulations; and (iii) you have preserved in the Contribution all
   applicable attributions, copyright notices and licenses for any
   third party software or data included in the Contribution.

3. Except for the licenses granted in this Agreement, you reserve all
   right, title and interest in your Contribution.

4. You hereby grant to Brigham, with the right to sublicense, a
   perpetual, worldwide, non-exclusive, no charge, royalty-free,
   irrevocable license to use, reproduce, make derivative works of,
   display and distribute the Contribution. If your Contribution is
   protected by patent, you hereby grant to Brigham, with the right to
   sublicense, a perpetual, worldwide, non-exclusive, no-charge,
   royalty-free, irrevocable license under your interest in patent
   rights covering the Contribution, to make, have made, use, sell and
   otherwise transfer your Contribution, alone or in combination with
   any other code.

5. You acknowledge and agree that Brigham may incorporate your
   Contribution into Slicer and may make Slicer available to members
   of the public on an open source basis under terms substantially in
   accordance with the Software License set forth in Part B of this
   Agreement. You further acknowledge and agree that Brigham shall
   have no liability arising in connection with claims resulting from
   your breach of any of the terms of this Agreement.

6. YOU WARRANT THAT TO THE BEST OF YOUR KNOWLEDGE YOUR CONTRIBUTION
   DOES NOT CONTAIN ANY CODE THAT REQUIRES OR PRESCRIBES AN "OPEN
   SOURCE LICENSE" FOR DERIVATIVE WORKS (by way of non-limiting
   example, the GNU General Public License or other so-called
   "reciprocal" license that requires any derived work to be licensed
   under the GNU General Public License or other "open source
   license").

PART B. DOWNLOADING AGREEMENT - License from Brigham with Right to
Sublicense ("Software License").

1. As used in this Software License, "you" means the individual
   downloading and/or using, reproducing, modifying, displaying and/or
   distributing the Software and the institution or entity which
   employs or is otherwise affiliated with such individual in
   connection therewith. The Brigham and Women's Hospital,
   Inc. ("Brigham") hereby grants you, with right to sublicense, with
   respect to Brigham's rights in the software, and data, if any,
   which is the subject of this Software License (collectively, the
   "Software"), a royalty-free, non-exclusive license to use,
   reproduce, make derivative works of, display and distribute the
   Software, provided that:

(a) you accept and adhere to all of the terms and conditions of this
Software License;

(b) in connection with any copy of or sublicense of all or any portion
of the Software, all of the terms and conditions in this Software
License shall appear in and shall apply to such copy and such
sublicense, including without limitation all source and executable
forms and on any user documentation, prefaced with the following
words: "All or portions of this licensed product (such portions are
the "Software") have been obtained under license from The Brigham and
Women's Hospital, Inc. and are subject to the following terms and
conditions:"

(c) you preserve and maintain all applicable attributions, copyright
notices and licenses included in or applicable to the Software;

(d) modified versions of the Software must be clearly identified and
marked as such, and must not be misrepresented as being the original
Software; and

(e) you consider making, but are under no obligation to make, the
source code of any of your modifications to the Software freely
available to others on an open source basis.

2. The license granted in this Software License includes without
   limitation the right to (i) incorporate the Software into
   proprietary programs (subject to any restrictions applicable to
   such programs), (ii) add your own copyright statement to your
   modifications of the Software, and (iii) provide additional or
   different license terms and conditions in your sublicenses of
   modifications of the Software; provided that in each case your use,
   reproduction or distribution of such modifications otherwise
   complies with the conditions stated in this Software License.

3. This Software License does not grant any rights with respect to
   third party software, except those rights that Brigham has been
   authorized by a third party to grant to you, and accordingly you
   are solely responsible for (i) obtaining any permissions from third
   parties that you need to use, reproduce, make derivative works of,
   display and distribute the Software, and (ii) informing your
   sublicensees, including without limitation your end-users, of their
   obligations to secure any such required permissions.

4. The Software has been designed for research purposes only and has
   not been reviewed or approved by the Food and Drug Administration
   or by any other agency. YOU ACKNOWLEDGE AND AGREE THAT CLINICAL
   APPLICATIONS ARE NEITHER RECOMMENDED NOR ADVISED. Any
   commercialization of the Software is at the sole risk of the party
   or parties engaged in such commercialization. You further agree to
   use, reproduce, make derivative works of, display and distribute
   the Software in compliance with all applicable governmental laws,
   regulations and orders, including without limitation those relating
   to export and import control.

5. The Software is provided "AS IS" and neither Brigham nor any
   contributor to the software (each a "Contributor") shall have any
   obligation to provide maintenance, support, updates, enhancements
   or modifications thereto. BRIGHAM AND ALL CONTRIBUTORS SPECIFICALLY
   DISCLAIM ALL EXPRESS AND IMPLIED WARRANTIES OF ANY KIND INCLUDING,
   BUT NOT LIMITED TO, ANY WARRANTIES OF MERCHANTABILITY, FITNESS FOR
   A PARTICULAR PURPOSE AND NON-INFRINGEMENT. IN NO EVENT SHALL
   BRIGHAM OR ANY CONTRIBUTOR BE LIABLE TO ANY PARTY FOR DIRECT,
   INDIRECT, SPECIAL, INCIDENTAL, EXEMPLARY OR CONSEQUENTIAL DAMAGES
   HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY ARISING IN ANY WAY
   RELATED TO THE SOFTWARE, EVEN IF BRIGHAM OR ANY CONTRIBUTOR HAS
   BEEN ADVISED OF THE POSSIBILITY OF SUCH DAMAGES. TO THE MAXIMUM
   EXTENT NOT PROHIBITED BY LAW OR REGULATION, YOU FURTHER ASSUME ALL
   LIABILITY FOR YOUR USE, REPRODUCTION, MAKING OF DERIVATIVE WORKS,
   DISPLAY, LICENSE OR DISTRIBUTION OF THE SOFTWARE AND AGREE TO
   INDEMNIFY AND HOLD HARMLESS BRIGHAM AND ALL CONTRIBUTORS FROM AND
   AGAINST ANY AND ALL CLAIMS, SUITS, ACTIONS, DEMANDS AND JUDGMENTS
   ARISING THEREFROM.

6. None of the names, logos or trademarks of Brigham or any of
   Brigham's affiliates or any of the Contributors, or any funding
   agency, may be used to endorse or promote products produced in
   whole or in part by operation of the Software or derived from or
   based on the Software without specific prior written permission
   from the applicable party.

7. Any use, reproduction or distribution of the Software which is not
   in accordance with this Software License shall automatically revoke
   all rights granted to you under this Software License and render
   Paragraphs 1 and 2 of this Software License null and void.

8. This Software License does not grant any rights in or to any
   intellectual property owned by Brigham or any Contributor except
   those rights expressly granted hereunder.

PART C. MISCELLANEOUS

This Agreement shall be governed by and construed in accordance with
the laws of The Commonwealth of Massachusetts without regard to
principles of conflicts of law. This Agreement shall supercede and
replace any license terms that you may have agreed to previously with
respect to Slicer.

SlicerHeart project notice
https://github.com/SlicerHeart/SlicerHeart/blob/master/LICENSE

BSD 3-Clause License

Copyright (c) 2021, SlicerHeart Contributors (https://github.com/SlicerHeart/SlicerHeart)
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
