---
type: project
title: Private Fix App
description: A local-only Android maintenance and diagnostics app for storage, battery, thermal health, and privacy reviews.
category: Android Development
technologies: [Kotlin, Jetpack Compose, Material 3, Room, SQLCipher, WorkManager]
tags: [android, privacy, diagnostics, battery]
links:
  - label: SOURCE CODE
    url: https://github.com/Radiant-Blaze/private-fix-app
order: 3
published: true
---
Private Fix App brings phone maintenance and diagnostics together in an Android app. It includes review-first storage cleanup, battery and thermal diagnostics, read-only system audits, and local reports.

The app is designed to keep data on-device: it has no accounts, ads, analytics, tracking, or `INTERNET` permission. Deletions require explicit review, and scheduled scans only notify.

Latest release: **`1.7.0`** (versionCode 11). The optional foreground battery monitor now restarts after device reboot, quickshot, or an app update when the user had it enabled and notifications are allowed; a monitor stopped from its notification or Settings stays stopped.
