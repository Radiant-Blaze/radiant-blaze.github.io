---
type: project
title: Lacuna
description: An offline evidence-trust analyzer for Windows DFIR bundles that verifies evidence integrity, assesses investigation-window coverage, and produces evidence-linked findings.
category: Cybersecurity
technologies: [Python, PowerShell, Jinja2, PyYAML, PyInstaller]
tags: [dfir, forensics, windows, evidence, security]
links:
  - label: SOURCE CODE
    url: https://github.com/Radiant-Blaze/Lacuna
order: 4
date: 2026-12-22
published: true
---
Lacuna analyzes Windows digital forensics and incident response bundles offline. It verifies bundle manifests, keeps trust states (`trusted`, `degraded`, `suppressed`, `unavailable`) distinct from coverage states (`observed`, `partial`, `blind`, `not_collected`), and evaluates whether expected telemetry exists across the investigation window.

A read-only PowerShell collector records unavailable sources without changing host state, while the analyzer emits JSON, Markdown, and HTML reports in which every finding cites its evidence and explains what it does not establish. Reports may contain sensitive case data; Lacuna has no automatic redaction and makes no legal-admissibility claim.

Currently at release candidate `1.0.0` under the Apache-2.0 license. Windows 10 and non-English Windows UI compatibility have not been validated.
