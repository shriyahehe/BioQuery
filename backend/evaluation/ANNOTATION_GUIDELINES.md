
# EIE Real-Paper Evaluation Annotation Guidelines

Version: 1.0

## 1. Purpose

This protocol defines how human reviewers assign reference evidence labels to claims extracted from real biomedical research papers.

The objective is to evaluate whether the Evidence Integrity Engine (EIE) correctly assesses the relationship between a claim and its cited source passages.

The benchmark must measure evidence support, not whether a claim sounds scientifically plausible.

## 2. Evidence labels

Every claim must receive exactly one of four labels.

### supported

Use when the cited passage directly establishes the material elements of the claim.

### partially_supported

Use when the cited passage establishes a meaningful part of the claim but does not establish another material element.

Examples:
- The finding applies to one subgroup but the claim generalizes to all participants.
- The outcome is supported but the claimed magnitude is not.
- The association is established but the claim overstates its scope.

### contradicted

Use only when the cited passage directly establishes a finding incompatible with a material element of the claim.

Do not use this label merely because the passage fails to establish the claim.

### insufficient_evidence

Use when the cited passage does not provide enough information to establish whether the claim is true or false.

Examples:
- No statistically significant difference was detected.
- The passage discusses the topic but does not report the claimed outcome.
- The available results do not establish the claimed causal relationship.

Lack of statistical significance alone does not prove the absence of an effect.

## 3. Case selection requirements

Each benchmark case must contain:

- A unique case ID.
- A biomedical research claim.
- One or more exact source passages.
- The source paper's title.
- A DOI or PMID when available.
- A stable passage identifier.
- The expected evidence label.
- A human-written annotation rationale.

Prefer claims involving actual reported findings rather than broad background statements.

## 4. Passage requirements

Passages must be copied faithfully from the source paper.

Record:
- Exact passage text.
- Paper section.
- Page number when available.
- DOI, PMID or PMC identifier.
- Source URL or persistent identifier.

Do not rewrite passages to make the model's task easier.

Do not combine unrelated passages without recording each passage separately.

Preserve relevant qualifications, statistical results and population details.

## 5. Annotation procedure

For each case:

1. Read the claim.
2. Read only the passages supplied as evidence.
3. Identify the material elements of the claim.
4. Determine which elements are established by the passages.
5. Assign one of the four evidence labels.
6. Write a concise rationale explaining the decision.

Do not use outside knowledge to decide whether the cited passages support the claim.

## 6. Reviewer independence

Where practical, two reviewers should label each case independently.

Reviewers must not see:
- The model's predicted label.
- The model's rationale.
- The other reviewer's annotation.

Disagreements must be reviewed and resolved before the case is included in the final gold benchmark.

Record unresolved disagreements rather than silently choosing a label.

## 7. Model evaluation safeguards

The gold label and human rationale must never be included in the model assessment input.

The model should receive only:
- The claim.
- The exact cited passages.
- Necessary non-gold metadata.

The evaluation runner may compare the model prediction with the gold label only after assessment is complete.

## 8. Quality controls

Before accepting a case:

- Confirm the source paper exists.
- Confirm the passage matches the source.
- Confirm the claim is understandable without hidden context.
- Confirm the gold label follows the definitions in this document.
- Confirm the case does not expose its gold label to the model.
- Confirm the case ID is unique.

## 9. Limitations

Human labels are reference judgments, not absolute scientific truth.

The benchmark evaluates whether the model assesses the supplied passages appropriately. It does not establish that the original research is valid, reproducible or free from bias.

Synthetic and real-paper benchmark results must be reported separately.
