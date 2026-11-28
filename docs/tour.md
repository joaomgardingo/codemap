# A tour of codemap

Every picture here comes from the bookshop example. [Open it live](https://joaomgardingo.github.io/codemap/) or run `npm run dev -- examples/bookshop`.

## Journeys, step by step

A journey starts with a person ("A reader presses Pay") and follows the request hop by hop, with packets moving on the canvas and a caption that says what happens.

![A journey playing through a small bookshop: the reader pays, the API charges the card with retries, and a worker sends the receipt](media/hero.gif)

## Example data at every step

Each step can carry a sample: the request, the rows, the email, the log. New or changed columns light up as the data flows from input to output, and the side panel names the file and line behind the step.

![The payment step: provider logs on the left, the paid order row on the right, and the code location in the side panel](media/pr-mode.png)

## What can go wrong

Problem and fix cases play on the same canvas. A counterexample puts "what you would expect" next to "what actually happens".

![A failure case: the provider returns 503, and the order stays pending instead of failed](media/failure-case.png)

## PR mode: before and after

Point a map at both sides of a pull request (or a GitLab merge request). Blocks and links get **new**, **changed** and **removed** marks, the side panel lists everything the change touches, and every journey switches between Before and After on the same step.

![Switching the payment step between Before (one attempt, then failure) and After (up to three attempts)](media/before-after.gif)

Put the link in the PR description and reviewers see what the change does to the running system, not just the diff. How to set one up: [PR maps](how-it-works.md#pr-maps).

## Product and Engineer views

The Product view keeps to plain words. The Engineer view adds technical notes and a link to the file and line behind every block and step.

## Find anything

Press <kbd>Ctrl</kbd> <kbd>K</kbd> (or <kbd>/</kbd>) to jump to any journey, case, block or map.

![The search palette listing blocks and journeys that match "receipt"](media/search.png)

## Dark mode and phones

The theme follows your system, and the button in the top bar switches it. On a phone the canvas fills the screen and follows the current step, navigation is a drawer, details are a bottom sheet, and you pinch to zoom.

<p align="center"><img src="media/phone.png" alt="The map on a phone: the payment step with Before and After buttons" width="300"></p>
