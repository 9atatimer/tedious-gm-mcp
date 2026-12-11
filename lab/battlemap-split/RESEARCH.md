# Battlemap split: literature note for training choices

Purpose: justify how we train the staging segmenter (stage 1) and the
inpainter (stage 2). Every claim carries a citation key from References.
"Our inference" marks reasoning that no source states directly. All
sources were accessed 2026-12-10; each reference says whether it was
verified against the primary source.

## Bottom line for us

- Freeze the backbone and train a light head or low-rank adapters; do
  not full-fine-tune. Decoder-only tuning of SAM lags badly behind LoRA
  and adapters on domain-shifted data (Road IoU: decoder-only 48.6, LoRA
  62.2, Conv-LoRA 62.6; 12-class mIoU: 49.97, 66.01, 67.09) [Zhong2024]. PEFT in encoder and decoder beat
  other strategies in a large SAM study [Gu2024]. Frozen DINOv2 features
  with a linear head already reach 44.3-49.0 mIoU on ADE20K [Oquab2023],
  and Meta's own DINOv3 demo trains a foreground segmenter from 9
  images [DINOv3repo].
- First baseline to try: frozen DINOv2 (Apache-2.0) patch features ->
  linear or small conv head on the coarse staging mask. Second: SAM or
  SAM 2 (Apache-2.0) with LoRA / Conv-LoRA. DINOv3 and SAM 3 work but
  sit under Meta's custom licences with gated weights
  [DINOv3repo, DINOv3lic, SAM3repo].
- Our ~410 maps are far below vendor "train from scratch quality" counts
  (Ultralytics: >=1500 images and >=10000 instances per class)
  [UltralyticsTips], but those counts assume training a detector, not a
  frozen foundation model; Conv-LoRA's benchmarks train on 498-5000
  images [Zhong2024]. Our inference: a few hundred maps tiled into many
  crops is in the workable range for a frozen-backbone head.
- Dungeondraft object polygons are partial labels. Ultralytics says
  "Partial labeling will not work" for its detectors [UltralyticsTips];
  sparse-annotation work shows unlabeled objects treated as background
  hurt training [Suri2023]. Our inference: use an ignore region (or
  loss masking) for pixels we cannot vouch for, not "background".
- Copy-paste is the cheapest way to multiply labelled props: random
  placement, no blending, no context model needed, biggest gain in the
  low-data regime (+6.9 box AP at 10% of COCO) [Ghiasi2021]. Synthetic
  plus 10% real beat all-real in cut-and-paste detection [Dwibedi2017].
- For removal with shadows, real counterfactual pairs carry the effect:
  ObjectDrop trained removal from 2,500 photographed pairs (lighting
  held fixed) [Winter2024]; video-frame pairs (134,281) beat synthetic
  MULAN pairs on every metric [Wei2025]. Our mixed-lighting before/after
  pairs violate ObjectDrop's capture condition; no source covers that.
- LaMa (Apache-2.0) is trained on 256x256 crops yet generalises to
  higher resolution [Suvorov2022]; fine-tuning it on small domains has
  been done with an added L1 "stay close to pretrained" term
  [Chlopowiec2024]. No source gives a minimum image count for LaMa
  fine-tuning.
- Hold out whole creators, not random tiles: domain-held-out evaluation
  exposes large gaps (iWildCam macro F1 47.0 ID vs 31.0 OOD) [Koh2021];
  leave-one-domain-out is the standard art-style protocol [Li2017].
  Photo-trained detectors drop from ~50-55 to ~26 mAP on clipart
  [Inoue2018]. Small test sets are routinely underpowered [Card2020,
  Bouthillier2021].
- MPS works for this scale: PyTorch supports training on MPS, with no
  float64 [PyTorchMPS]; op gaps are tracked and fall back to CPU via
  PYTORCH_ENABLE_MPS_FALLBACK=1 [PyTorchMPSops]. Avoid Ultralytics
  (AGPL-3.0) unless we accept its copyleft [UltralyticsRepo].

## Full fine-tune vs parameter-efficient adaptation

- SAM is trained on SA-1B, "over 1 billion masks on 11M licensed and
  privacy respecting images" (abstract) [Kirillov2023]. It segments
  class-agnostically; semantic "is this a prop" needs added training.
- SAM fails on some domains (shadow detection, camouflage); SAM-Adapter
  injects domain information via lightweight adapters instead of
  fine-tuning the network and reports state of the art on those tasks
  (abstract) [Chen2023].
- Conv-LoRA [Zhong2024], ICLR 2024: LoRA "freezes the pre-trained model
  weights" (Sec. 3.1); prompt encoder frozen, mask decoder fully tuned
  (Sec. 3.2). Trainable share: Conv-LoRA 4.02M (0.63%), LoRA 4.00M
  (0.62%), decoder-only 3.51M (0.55%) (Table 1). Road IoU: decoder-only
  48.6, Adapter 61.5, LoRA 62.2, Conv-LoRA 62.6 (Table 1). Multi-class
  mIoU: decoder-only 49.97, LoRA 66.01, Conv-LoRA 67.09 (Table 2). No
  full fine-tune baseline is reported. Few-shot on Trans10K-v2
  (Appendix H, Table 15): 1-shot mIoU 13.32 LoRA / 14.53 Conv-LoRA;
  16-shot 38.11 / 38.63. Code ships in AutoGluon (Apache-2.0)
  [AutoGluonRepo].
- Gu et al. (MELBA 2025): "fine-tuning strategies that use
  parameter-efficient learning in both the encoder and decoder are
  superior to other strategies"; architecture has small effect
  (abstract) [Gu2024].
- LoRA itself: frozen weights plus low-rank updates; for GPT-3 it cut
  trainable parameters "by 10,000 times" and GPU memory 3x (abstract)
  [Hu2021].
- PerSAM-F adapts SAM one-shot by training 2 parameters "within 10
  seconds" (abstract) [Zhang2023]. Useful only for a single concept; our
  staging class is visually diverse.
- SAM 2 is "more accurate and 6x faster than" SAM on images (abstract)
  [Ravi2024]; its repo ships training/fine-tuning code under Apache-2.0
  and needs a custom CUDA kernel that may be skipped [SAM2repo].
- DINOv2 frozen backbone + linear head on ADE20K (Table 10): ViT-S/14
  44.3, ViT-B/14 47.3, ViT-L/14 47.7, ViT-g/14 49.0 mIoU; "+ms" 47.2 /
  51.3 / 53.1 / 53.0 [Oquab2023]. DINOv3 claims dense features that
  "significantly surpass" prior SSL models [Simeoni2025]; its repo has a
  notebook training a linear (logistic regression) foreground
  segmenter on DINOv3 ViT-L features from "9 training image / mask
  pairs", with masks quantised to the 16 px patch grid [DINOv3repo].
- Mask2Former is a universal segmentation architecture (57.7 mIoU
  ADE20K, abstract) [Cheng2022], but its repo was archived 2025-01-01
  [Mask2FormerRepo]; heavier to train and maintain than a linear head.
- YOLO-seg: YOLO26n-seg 2.7M params, 33.9 mask mAP50-95 on COCO
  [UltralyticsSeg]. Trains end-to-end (no frozen foundation features),
  hence the larger data counts in [UltralyticsTips].
- Why PEFT wins at a few hundred images (our inference from the above):
  frozen features keep the generic knowledge, few trainable parameters
  limit overfitting, and memory fits a 64 GB laptop. Coarse masks suit
  a patch-level head (16 px DINOv3 / 14 px DINOv2 patches).

## Corpus sizes

- Ultralytics (YOLOv5 tips page): ">= 1500 images per class
  recommended", ">= 10000 instances (labeled objects) per class",
  "about 0-10% background images", "Partial labeling will not work",
  pretrained weights "Recommended for small to medium-sized datasets"
  [UltralyticsTips].
- Datasets used in PEFT-for-SAM work (Conv-LoRA Appendix C): leaf
  disease 498 train, Massachusetts Roads 1,107 train, Kvasir 1,000 total
  (9:1), CVC-612 612 total, SBU shadow 4,085 train [Zhong2024]. These
  are the published scale of "domain adaptation works".
- Clipart1k 1,000, Watercolor2k 2,000, Comic2k 2,000 images (Table 1);
  fine-tuning on target instance labels lifts Clipart1k mAP from 26.2 to
  50.0 (Faster R-CNN), 26.8 to 55.4 (SSD300) [Inoue2018]. One thousand
  in-domain art images roughly doubled detection quality.
- Performance grows "logarithmically based on volume of training data"
  [Sun2017]: doubling data buys a roughly constant gain, so more maps
  help but with diminishing returns.
- Inpainting: big-lama was trained on "a subset of 4.5M images from
  Places-Challenge" at 256x256 crops (Sec. 3.4) [Suvorov2022]; the
  repo's custom-dataset guide suggests at least 2,000 images for val and
  eval [LaMaRepo]. A LaMa fine-tune on a small medical domain ran 500
  epochs per class at 256x256 with an added L1 term (weight 10) to stay
  near pretrained behaviour (Sec. 3.2.2-3.2.3); the image count is not
  stated [Chlopowiec2024].
- Diffusion adaptation: DreamBooth needs "typically 3-5" images of a
  subject (Sec. 3) [Ruiz2023]. That is subject personalisation, not
  inpainting; we found no source giving a corpus size for an inpainting
  LoRA. Unverified gap.

## Object removal including shadows and reflections

- ObjectDrop [Winter2024]: "we collected 2,500 such counterfactual
  pairs" (Sec. 4.1), shot on a tripod "avoiding camera movement,
  lighting changes or motion of other objects". Removal handles
  "occlusions, shadows, and reflections" (abstract). Bootstrapped
  insertion data: "350K image, around 140 times bigger" (Sec. 5.1);
  fine-tuning on the 2,500 pairs alone scores lower than with bootstrap
  (PSNR 20.178 vs 21.625, Table 1). No comparison to composite data.
- OmniEraser [Wei2025]: Video4Removal has "134,281 high-quality
  photorealistic triplets" from video frames (Sec. 3.1) with real
  shadows and reflections. Same FLUX.1 prior on RemovalBench (Table 2):
  FID 39.52 (Video4Removal) vs 85.27 (RORD) vs 97.49 (MULAN, generated
  by off-the-shelf models). Real pairs beat synthetic ones by a wide
  margin.
- RORem [Li2025]: started from 60K open-source pairs, grew to "over 200K
  pairs" with human-in-the-loop selection; Stable Diffusion base;
  success rate up more than 18% (abstract).
- LaMa's training masks are random wide strokes and boxes (Sec. 2.3)
  and the paper does not discuss shadows [Suvorov2022]. Our inference:
  LaMa only removes what the mask covers, so stage 1 must dilate masks
  over drop shadows, or stage 2 must be trained on pairs where the
  shadow is part of the removed region.
- Our before/after map sets differ in lighting; ObjectDrop explicitly
  avoided that [Winter2024]. No source found on training removal from
  lighting-mismatched pairs. Unverified gap; our inference: use them
  for evaluation or for mask targets (difference maps after lighting
  normalisation) rather than as pixel-exact supervision.

## Synthetic data, copy-paste, and partial labels

- Simple Copy-Paste [Ghiasi2021], CVPR 2021: random placement "works
  well" (Sec. 3); no-blending equals blending (Table 10, 43.7 mask AP
  both); no context modelling needed (Sec. 2); "most helpful in the low
  data regime (10% of COCO) yielding a 6.9 box AP improvement" over SSJ
  (Sec. 4.3, Fig. 5); 75% of COCO with Copy-Paste matches 100% without.
- Cut, Paste and Learn [Dwibedi2017]: only "patch-level realism" is
  needed; naive pasting artifacts hurt, and the paper shows how to make
  detectors ignore them; synthetic plus 10% real beats all-real
  (abstract).
- Sim-to-real for us (our inference): Dungeondraft renders share asset
  packs with many sold maps, but hand-painted maps are a different
  style; Inoue's photo-to-art drop (about 50 -> 26 mAP) [Inoue2018] is
  the size of gap to expect when a model never sees a style.
- Partial labels: Ultralytics says partial labelling "will not work"
  [UltralyticsTips]; SparseDet (ICCV 2023) shows sparse annotations
  "reduce the performance of object detectors" and treats unlabeled
  regions with self-supervision instead of as negatives [Suri2023].
  Dungeondraft exports only sight-blocking objects, so most props are
  unlabeled; mask those pixels out of the loss rather than calling them
  background (our inference).

## Evaluation set sizing and held-out design

- WILDS: "standard training yields substantially lower
  out-of-distribution than in-distribution performance" on all 10
  datasets (abstract); iWildCam splits by "disjoint sets of camera
  traps" (Sec. 4.1.1); macro F1 47.0 ID vs 31.0 OOD (Table 1)
  [Koh2021]. Creator = camera trap for us.
- PACS: 9,991 images, 4 domains (photo, art painting, cartoon, sketch),
  7 classes; train on three domains, "test on the whole held-out
  domain" (Sec. 4.1, 4.3.1) [Li2017].
- RF100: 100 datasets, 7 domains, 224,714 images; COCO-style benchmarks
  make it "difficult to assert the degree of generalization" (abstract)
  [Ciaglia2022].
- Power: "underpowered experiments are common"; MT test sets of about
  2,000 sentences have about 75% power to detect 1 BLEU (abstract)
  [Card2020]. Variance from data sampling, seeds and hyperparameters
  "impact markedly the results"; randomise more sources of variation
  when comparing (abstract) [Bouthillier2021].
- Our inference: pixels in one map are highly correlated, so the unit
  of evaluation is the map (or creator), not the pixel. Hold out 2-3
  whole creators plus the before/after sets; report per-map IoU with
  bootstrap confidence intervals over maps; treat a difference as real
  only if it survives resampling and seeds.

## Practical: Apple Silicon and licences

- PyTorch MPS "enables high-performance training on GPU for macOS
  devices"; float64 and complex128 are unsupported and cannot be moved
  to MPS; current docs require macOS 15.0+ [PyTorchMPS]. Missing ops are
  tracked in an open issue; PYTORCH_ENABLE_MPS_FALLBACK=1 runs them on
  CPU (comments) [PyTorchMPSops].
- Ultralytics supports device=mps; MPS stays NCHW (channels_last
  ignored) [UltralyticsTrain].
- SAM 2 setup is CUDA-oriented (custom CUDA kernel, autocast("cuda")
  in examples) [SAM2repo]; expect to patch device strings for MPS.
- Local check (not a citation): torch 2.11.0 on this M1 Max reports MPS
  available, and torch.fft.rfftn / irfftn (the ops in LaMa's Fourier
  convolutions) run on MPS.
- Licences (each read from the repo or its LICENSE file):
  - SAM: Apache 2.0 [SAMrepo]
  - SAM 2: checkpoints, demo and training code Apache 2.0 [SAM2repo]
  - SAM 3: "SAM License", custom, royalty-free grant incl. derivatives,
    bans ITAR/military uses, weights gated on Hugging Face [SAM3repo]
  - SAM-Adapter code (tianrun-chen/SAM-Adapter-PyTorch): MIT
    [SAMAdapterRepo]
  - Conv-LoRA code in AutoGluon: Apache-2.0 [AutoGluonRepo]
  - DINOv2: code and weights Apache 2.0 (Cell-DINO and XRay-DINO
    excepted) [DINOv2repo]
  - DINOv3: "DINOv3 License", custom; royalty-free grant, must ship the
    agreement with redistributions, military/ITAR uses barred, weights
    gated [DINOv3repo, DINOv3lic]
  - Mask2Former: "majority ... MIT", parts Apache-2.0; archived
    [Mask2FormerRepo]
  - Ultralytics: AGPL-3.0 or paid Enterprise licence [UltralyticsRepo]
  - LaMa: Apache 2.0 [LaMaRepo]
  - Grounding DINO: Apache 2.0 [GroundingDINORepo]

## References

- [AutoGluonRepo] AutoGluon contributors. autogluon (examples/automm/Conv-LoRA). GitHub, 2024. https://github.com/autogluon/autogluon/tree/master/examples/automm/Conv-LoRA -- accessed 2026-12-10, verified (directory listing and Apache-2.0 via GitHub API).
- [Bouthillier2021] Bouthillier, Delaunay, Bronzi, et al. Accounting for Variance in Machine Learning Benchmarks. MLSys 2021. https://arxiv.org/abs/2103.03098 -- accessed 2026-12-10, verified (abstract only).
- [Card2020] Card, Henderson, Khandelwal, Jia, Mahowald, Jurafsky. With Little Power Comes Great Responsibility. EMNLP 2020. https://arxiv.org/abs/2010.06595 -- accessed 2026-12-10, verified (abstract).
- [Chen2023] Chen, Zhu, Ding, Cao, Wang, Li, Sun, Mao, Zang. SAM Fails to Segment Anything? -- SAM-Adapter: Adapting SAM in Underperformed Scenes. arXiv 2023. https://arxiv.org/abs/2304.09148 -- accessed 2026-12-10, verified (abstract).
- [Cheng2022] Cheng, Misra, Schwing, Kirillov, Girdhar. Masked-attention Mask Transformer for Universal Image Segmentation. CVPR 2022. https://arxiv.org/abs/2112.01527 -- accessed 2026-12-10, verified (abstract).
- [Chlopowiec2024] Chlopowiec, Chlopowiec, Galus, Cebula, Tabakov. Local Lesion Generation is Effective for Capsule Endoscopy Image Data Augmentation in a Limited Data Setting. arXiv 2024. https://arxiv.org/abs/2411.03098 -- accessed 2026-12-10, verified (Sec. 3.2).
- [Ciaglia2022] Ciaglia, Zuppichini, Guerrie, McQuade, Solawetz. Roboflow 100: A Rich, Multi-Domain Object Detection Benchmark. arXiv 2022. https://arxiv.org/abs/2211.13523 -- accessed 2026-12-10, verified (abstract).
- [DINOv2repo] Meta AI. facebookresearch/dinov2 README. GitHub. https://github.com/facebookresearch/dinov2 -- accessed 2026-12-10, verified.
- [DINOv3lic] Meta AI. DINOv3 License. GitHub. https://github.com/facebookresearch/dinov3/blob/main/LICENSE.md -- accessed 2026-12-10, verified.
- [DINOv3repo] Meta AI. facebookresearch/dinov3 README and notebooks/foreground_segmentation.ipynb. GitHub. https://github.com/facebookresearch/dinov3 -- accessed 2026-12-10, verified (notebook read directly).
- [Dwibedi2017] Dwibedi, Misra, Hebert. Cut, Paste and Learn: Surprisingly Easy Synthesis for Instance Detection. ICCV 2017. https://arxiv.org/abs/1708.01642 -- accessed 2026-12-10, verified (abstract).
- [Ghiasi2021] Ghiasi, Cui, Srinivas, Qian, Lin, Cubuk, Le, Zoph. Simple Copy-Paste is a Strong Data Augmentation Method for Instance Segmentation. CVPR 2021. https://arxiv.org/abs/2012.07177 -- accessed 2026-12-10, verified (Sec. 2-4.3, Table 10).
- [GroundingDINORepo] IDEA Research. GroundingDINO LICENSE. GitHub. https://github.com/IDEA-Research/GroundingDINO -- accessed 2026-12-10, verified (LICENSE file).
- [Gu2024] Gu, Dong, Yang, Mazurowski. How to build the best medical image segmentation algorithm using foundation models: a comprehensive empirical study with Segment Anything Model. MELBA vol. 3, 2025. https://arxiv.org/abs/2404.09957 -- accessed 2026-12-10, verified (abstract only; few-shot numbers not read).
- [Hu2021] Hu, Shen, Wallis, Allen-Zhu, Li, Wang, Wang, Chen. LoRA: Low-Rank Adaptation of Large Language Models. arXiv 2021 (ICLR 2022). https://arxiv.org/abs/2106.09685 -- accessed 2026-12-10, verified (abstract; ICLR venue from memory, unverified).
- [Inoue2018] Inoue, Furuta, Yamasaki, Aizawa. Cross-Domain Weakly-Supervised Object Detection through Progressive Domain Adaptation. CVPR 2018. https://arxiv.org/abs/1803.11365 -- accessed 2026-12-10, verified (Tables 1-3 via ar5iv).
- [Kirillov2023] Kirillov, Mintun, Ravi, et al. Segment Anything. ICCV 2023. https://arxiv.org/abs/2304.02643 -- accessed 2026-12-10, verified (abstract; ICCV venue from memory, unverified).
- [Koh2021] Koh, Sagawa, et al. WILDS: A Benchmark of in-the-Wild Distribution Shifts. ICML 2021. https://arxiv.org/abs/2012.07421 -- accessed 2026-12-10, verified (abstract, Sec. 4.1.1, Table 1 via ar5iv; ICML venue from memory, unverified).
- [LaMaRepo] advimman. lama README and LICENSE. GitHub. https://github.com/advimman/lama -- accessed 2026-12-10, verified (LICENSE file is Apache 2.0).
- [Li2017] Li, Yang, Song, Hospedales. Deeper, Broader and Artier Domain Generalization. ICCV 2017. https://arxiv.org/abs/1710.03077 -- accessed 2026-12-10, verified (Sec. 4.1, 4.3.1 via ar5iv).
- [Li2025] Li, Yang, Guo, Zhang. RORem: Training a Robust Object Remover with Human-in-the-Loop. arXiv 2025. https://arxiv.org/abs/2501.00740 -- accessed 2026-12-10, verified (abstract).
- [Mask2FormerRepo] Meta AI. facebookresearch/Mask2Former README. GitHub. https://github.com/facebookresearch/Mask2Former -- accessed 2026-12-10, verified.
- [Oquab2023] Oquab, Darcet, Moutakanni, et al. DINOv2: Learning Robust Visual Features without Supervision. TMLR 2024. https://arxiv.org/abs/2304.07193 -- accessed 2026-12-10, verified (Table 10; TMLR venue from memory, unverified).
- [PyTorchMPS] PyTorch. MPS backend notes. https://docs.pytorch.org/docs/2.15/notes/mps.html -- accessed 2026-12-10, verified.
- [PyTorchMPSops] PyTorch. General MPS op coverage tracking issue #77764. GitHub. https://github.com/pytorch/pytorch/issues/77764 -- accessed 2026-12-10, verified (fallback described in comments, not official docs).
- [Ravi2024] Ravi, Gabeur, Hu, et al. SAM 2: Segment Anything in Images and Videos. arXiv 2024. https://arxiv.org/abs/2408.00714 -- accessed 2026-12-10, verified (abstract).
- [Ruiz2023] Ruiz, Li, Jampani, Pritch, Rubinstein, Aberman. DreamBooth: Fine Tuning Text-to-Image Diffusion Models for Subject-Driven Generation. CVPR 2023. https://arxiv.org/abs/2208.12242 -- accessed 2026-12-10, verified (Sec. 3 via ar5iv).
- [SAM2repo] Meta AI. facebookresearch/sam2 README. GitHub. https://github.com/facebookresearch/sam2 -- accessed 2026-12-10, verified.
- [SAM3repo] Meta AI. facebookresearch/sam3 README and LICENSE (paper arXiv 2511.16719). GitHub. https://github.com/facebookresearch/sam3 -- accessed 2026-12-10, verified (LICENSE grant and trade-control clauses read).
- [SAMAdapterRepo] Chen et al. tianrun-chen/SAM-Adapter-PyTorch. GitHub. https://github.com/tianrun-chen/SAM-Adapter-PyTorch -- accessed 2026-12-10, verified (MIT via GitHub API).
- [SAMrepo] Meta AI. facebookresearch/segment-anything README. GitHub. https://github.com/facebookresearch/segment-anything -- accessed 2026-12-10, verified.
- [Simeoni2025] Simeoni, Vo, Seitzer, et al. DINOv3. arXiv 2025. https://arxiv.org/abs/2508.10104 -- accessed 2026-12-10, verified (abstract).
- [Sun2017] Sun, Shrivastava, Singh, Gupta. Revisiting Unreasonable Effectiveness of Data in Deep Learning Era. ICCV 2017. https://arxiv.org/abs/1707.02968 -- accessed 2026-12-10, verified (abstract).
- [Suri2023] Suri, Rambhatla, Chellappa, Shrivastava. SparseDet: Improving Sparsely Annotated Object Detection with Pseudo-positive Mining. ICCV 2023. https://arxiv.org/abs/2201.04620 -- accessed 2026-12-10, verified (abstract).
- [Suvorov2022] Suvorov, Logacheva, Mashikhin, et al. Resolution-robust Large Mask Inpainting with Fourier Convolutions. WACV 2022. https://arxiv.org/abs/2109.07161 -- accessed 2026-12-10, verified (Sec. 2.3, 3.3, 3.4 via ar5iv).
- [UltralyticsRepo] Ultralytics. ultralytics README (licence section). GitHub. https://github.com/ultralytics/ultralytics -- accessed 2026-12-10, verified.
- [UltralyticsSeg] Ultralytics. Instance Segmentation task docs. https://docs.ultralytics.com/tasks/segment/ -- accessed 2026-12-10, verified.
- [UltralyticsTips] Ultralytics. Tips for Best Training Results (YOLOv5). https://docs.ultralytics.com/yolov5/tutorials/tips_for_best_training_results/ -- accessed 2026-12-10, verified.
- [UltralyticsTrain] Ultralytics. Train mode docs. https://docs.ultralytics.com/modes/train/ -- accessed 2026-12-10, verified.
- [Wei2025] Wei, Yin, Zhang, et al. OmniEraser: Remove Objects and Their Effects in Images with Paired Video-Frame Data. arXiv 2025. https://arxiv.org/abs/2501.07397 -- accessed 2026-12-10, verified (Sec. 3.1, Table 2).
- [Winter2024] Winter, Cohen, Fruchter, Pritch, Rav-Acha, Hoshen. ObjectDrop: Bootstrapping Counterfactuals for Photorealistic Object Removal and Insertion. arXiv 2024. https://arxiv.org/abs/2403.18818 -- accessed 2026-12-10, verified (Sec. 4.1, 5.1, Table 1).
- [Zhang2023] Zhang, Jiang, Guo, et al. Personalize Segment Anything Model with One Shot. arXiv 2023. https://arxiv.org/abs/2305.03048 -- accessed 2026-12-10, verified (abstract).
- [Zhong2024] Zhong, Tang, He, Fang, Yuan. Convolution Meets LoRA: Parameter Efficient Finetuning for Segment Anything Model. ICLR 2024. https://arxiv.org/abs/2401.17868 -- accessed 2026-12-10, verified (Sec. 3, Tables 1, 2, 15, Appendix C).
