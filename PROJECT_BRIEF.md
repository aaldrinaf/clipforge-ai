# ClipForge AI --- Project Brief

## Product

ClipForge AI is a SaaS platform that turns long-form videos into
short-form clips for TikTok, Instagram Reels, and YouTube Shorts.

## Target users

-   Podcasters and interview creators
-   YouTubers and streamers
-   Social media managers and agencies
-   Small businesses creating video content

## Core user journey

1.  User creates an account and opens the dashboard.
2.  User uploads a video they own or are authorized to process.
3.  The system extracts metadata and audio.
4.  A transcription provider generates a timestamped transcript.
5.  An LLM identifies engaging moments grounded in the transcript.
6.  The user reviews and selects suggested clips.
7.  FFmpeg renders vertical clips with optional subtitles.
8.  The user previews and downloads the resulting MP4 files.

## MVP success criteria

The first real end-to-end milestone is: **Upload video → transcribe →
suggest timestamped moments → render at least one real MP4 clip →
download it.**

A polished dashboard without real video processing is not a completed
MVP.

## Core features

-   Authentication and protected user workspace
-   Video upload with validation and progress
-   Project history and processing status
-   Timestamped transcription
-   AI-assisted clip suggestions with rationale
-   9:16 clip rendering
-   Subtitle generation and editable caption styling
-   Titles, descriptions, hooks, and hashtags
-   MP4 export and downloads
-   Server-side credit accounting
-   Subscription-ready entitlements

## Product principles

-   Never fabricate transcript content, timestamps, processing progress,
    or completion states.
-   Clearly label demo/mock mode.
-   Keep user uploads private and isolate user data.
-   Prefer reliable, understandable workflows over excessive features.
-   Use accessible, responsive UI with useful loading, empty, and error
    states.

## Initial design direction

Premium dark SaaS interface; charcoal surfaces; restrained purple/blue
accents; clean typography; strong hierarchy; responsive layouts;
polished but practical creator-tool experience.

## Out of scope for the first MVP

-   Fully automatic viral prediction guarantees
-   Publishing directly to social platforms
-   Complex multi-user team management
-   Advanced face tracking if it delays a reliable center-crop fallback
-   Billing activation before payment webhooks are verified
