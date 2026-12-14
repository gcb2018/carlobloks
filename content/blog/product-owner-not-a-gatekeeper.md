---
layout: post
title:  "A product owner is not a gatekeeper"
date:   2026-12-14 11:51:00 +0100
categories: agile
description: The tests are green and the code is reviewed. So why is it still waiting for the product owner?
tags: ["agile", "product"]
ShowToc: false
draft: false
---

In one of my previous roles, approving deployments was part of my job as a product owner. The code was reviewed, the tests were green, and then it needed my click.

I'm not a developer. So what did that click add? Most of the time: a delay.

### It used to make sense

Building something was slow and expensive, so you wanted to be very sure before you started. That's how you end up with detailed tickets, long refinements and a product owner at the gate.

That has changed. You can have a working prototype in a day. AI does a lot of the groundwork and the tests run by themselves. If trying something takes less time than the meeting about it, I'd rather try it.

### What I do instead

* **Ask what really has to work.** "Can it be done by Friday?" Probably not all of it. But there is almost always a part that can, and that part is often what people needed in the first place.
* **Trust the green build.** If the tests pass and we can roll it back quickly, it doesn't have to wait for me.
* **Start with a small group.** You learn more from ten real users than from another round of feedback in a meeting room.
* **Let AI do the boring part.** It makes the first version, a person checks it. If that doesn't save time, we stop doing it.

### Where this works

[PLOTT](https://www.plottbuild.com/en/), the renovation app I'm building with Jason, has a blog. A new post gets a few automatic reviews, and if they all pass it goes live. Neither of us has to press a button. If one of the reviews has doubts, it comes to us.

### Trust doesn't come for free

This only works if green really means something. For me, tests, monitoring and alerts are part of the definition of done, not something we'll add later. If something breaks, we should know before a user has to tell us.

And you keep improving it. PLOTT reads the documents you upload, so you can search in them. The first version handled normal PDFs just fine. But a quote or a drawing from a builder is often partly a scan: a photo of a page, with no text in it. Our test files didn't look like that, so the tests had nothing to complain about.

So we added those files to the tests. The app now checks every page, reads the scanned ones too and keeps track of any page it couldn't read. And if processing a document crashes in production, we get an alert within minutes.

An extra approval from me wouldn't have helped here. Better tests do, and they run again with every release.

### So what is left for the product owner?

More than enough. Which problem do we solve first? What do we leave out? When is it good enough to show to people? Nobody's build is going to answer that.

And there are still things I want to look at before they go live: anything with payments or personal data, and everything you can't undo. That's a short list, and I like to keep it short.

What is waiting for your approval right now? And what would happen if it didn't have to?
