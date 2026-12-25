# CellVibe U251 NanoTracker full-cohort audit

**Prepared:** 21 December 2026  
**Project:** CellVibe — open infrastructure for reproducible quantitative cell mechanics  
**Dataset:** Harvard Dataverse, DOI [10.7910/DVN/G7ZSG7](https://doi.org/10.7910/DVN/G7ZSG7), version 1  
**Measurement source:** Public U251 optical-tweezers recordings exported from a Bruker/JPK NanoTracker 2

## Executive summary

CellVibe processed all **403 files** in the public U251 manifest. Every file was downloaded, checked against its Dataverse MD5 checksum, assigned a local SHA-256 provenance digest and parsed. Processing was distributed across **21 successful, non-overlapping batch jobs**.

The result is a complete file-integrity and recording-completeness audit, not a biological cohort analysis:

- **403/403** manifest files downloaded, MD5-verified and parsed.
- **0** download-integrity failures.
- **0** parser failures.
- **401** recordings matched the declared 15 seconds / 1,500,000 points.
- **2** recordings were incomplete and were explicitly retained as flagged records.
- No incomplete trace was padded, interpolated or represented as a full-length recording.

The two incomplete recordings were:

| Dataverse file ID | Parsed points | Declared points | Observed duration | Declared duration |
|---|---:|---:|---:|---:|
| 13106474 | 227,661 | 1,500,000 | 2.27660 s | 15 s |
| 13106613 | 97,485 | 1,500,000 | 0.97484 s | 15 s |

The strict all-files completeness gate therefore **did not pass**. This is an important result, not a reason to discard or conceal the two records.

## Processing and provenance

The immutable version-1 manifest contained 403 public file entries. The batch plan partitioned the manifest into 21 non-overlapping ranges: 20 batches of 20 files and one final batch of 3 files. All reports reconciled to the same manifest fingerprint and 403 unique Dataverse file IDs.

For each file, the pipeline:

1. Downloaded the source recording.
2. Verified the exact byte count and the Dataverse MD5 checksum.
3. Computed a SHA-256 digest for local provenance.
4. Parsed the NanoTracker text export.
5. Compared observed sample count and duration with the declared structure.
6. Retained incomplete files with explicit status rather than silently repairing them.

The total planned source volume was approximately 63.52 GB (59.15 GiB). Raw recordings were not committed to the repository.

## Exploratory baseline / raw-RMS decomposition

For each force channel, the audit calculated the population mean (μ), population standard deviation (σ) and raw RMS. It checked the identity:

`raw_RMS^2 = μ^2 + σ^2`

The identity check passed for every file/channel, with maximum relative error below `1.4 × 10⁻¹¹`.

Across all 403 parsed files, the median contribution of the mean/DC component to raw-RMS power was:

| Channel | Median mean/DC power fraction |
|---|---:|
| X | 99.79029% |
| Y | 99.98329% |
| Z | 99.99916% |

These are descriptive mathematical decompositions of the stored signals. They do **not** establish that the mean is an instrument bias, a physical offset or a biological signal. The instrument exports contain baseline-adjustment metadata, but the precise effect of those settings on the saved samples has not been independently validated. Physical interpretation requires further instrument-semantics and calibration review.

## What this audit establishes

It establishes that the 403 public files in the selected manifest were integrity-checked and parsed, and that two recordings did not meet their declared duration/point-count specification. It also documents file-level signal summaries and a reproducible method for identifying incomplete exports.

It does **not** establish:

- 403 independent cells or biological replicates;
- per-file cell identity, experimental condition, session or chamber mapping;
- a validated cellular phenotype, mechanical-integrity score or diagnostic marker;
- a CellVibe-induced treatment effect;
- an acoustic exposure effect or dose-response relationship;
- exact reproduction of the paper's pooled spectrum or PLS-DA workflow;
- clinical utility or independent laboratory reproduction.

The five selected CellVibe pilot recordings are separate from this public reference dataset and remain unanalyzed pending confirmation of their export headers, units and acquisition metadata.

## Why this matters for CellVibe

The audit illustrates the engineering problem CellVibe is trying to address: a successful parser is not enough. A research workflow must also preserve source provenance, declared units, calibration context, acquisition completeness and interpretation limits.

CellVibe's current software is an early-stage research toolkit for data inspection, descriptive quality control and experimental provenance. The longer-term research direction is to connect this measurement foundation with controlled acoustic exposure and cellular mechanotransduction. No CellVibe biological effect or validated acoustic stimulation protocol has been demonstrated.

## Source and further reading

- [Harvard Dataverse U251 reference dataset](https://doi.org/10.7910/DVN/G7ZSG7)
- [CellVibe research project page](https://pcj-portfolio.vercel.app/cellvibe.html)
- [CellVibe Workbench](https://cellvibe-workbench.vercel.app)
- [Public CellVibe Python source snapshot](https://github.com/Prakash-codeMaker/Prakash-codeMaker/tree/main/cellvibe)
- [CellVibe scientific validation policy](https://github.com/cell-vibe/cellvibe/blob/main/SCIENTIFIC_VALIDATION.md) (organization repository; access may be restricted)

**Status:** Technical audit summary. The results are exploratory file-level QC evidence and should not be interpreted as biological validation.
