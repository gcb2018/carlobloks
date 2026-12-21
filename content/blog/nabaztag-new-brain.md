---
layout: post
title:  "My Nabaztag got a new brain"
date:   2026-12-21 13:00:00 +0100
categories: home
description: A wifi rabbit from twenty years ago, brought back by its community, and now it talks back. A weekend project on top of other people's great work.
tags: ["raspberry", "pi", "home"]
ShowToc: false
draft: false
---

About twenty years ago I got a Nabaztag: a white plastic rabbit with wifi, made by the French company [Violet](https://en.wikipedia.org/wiki/Nabaztag). It read out the weather and messages, its belly lit up in different colours and its ears turned to show its mood. I had a lot of fun with it. For a gadget from that time it felt almost alive.

{{< figure src="/images/nabaztag/nabaztag.jpg" alt="A white Nabaztag rabbit with one ear up and one ear sideways" caption="Not mine, but mine looks just like it. " attr="Photo: Rama, CC BY-SA 2.0 FR, via Wikimedia Commons" attrlink="https://commons.wikimedia.org/wiki/File:Nabaztag-IMG_1666.jpg" >}}

Then it went quiet. Violet went bankrupt, the new owner switched the servers off in 2011, and without them the rabbit couldn't do much. Mine ended up on a shelf, looking cute and doing nothing.

Luckily the Nabaztag community didn't give up. They made the [TagTagTag board](https://www.tagtagtag.fr): a replacement board with a small Raspberry Pi that fits inside the rabbit, and [Pynab](https://github.com/nabaztag2018/pynab), the open-source software that makes it work again without Violet's servers. I gave my rabbit that second life, running [Wulfaz's newer version of Pynab](https://github.com/Wulfaz/pynab). Ears, lights and button all work again (well, except the right ear, which is broken).

Recently I wondered: wouldn't it be fun if it could actually talk back? That sounded like a nice weekend project. So now I hold its head button, ask a question, and it answers out loud while its ears move and its lights change. Behind it is a small program that runs next to Pynab, and a "brain" on a computer at home that talks to an AI model. You can pick which one, from OpenAI to Claude to a model running at home. It can look things up, remember earlier conversations and keep a little notebook.

It wasn't all smooth. In the first tests it heard "Real Madrid" as "aurealabrit" and went looking for a startup with that name, and when I asked its name, it gave me dinner ideas. A few fixes later it knows its own name.

To be clear: the hard work was done by others. Violet made the rabbit, the community brought it back to life with the TagTagTag board and Pynab, and I added the talking part on top. I called it Nabaztag Turbo, and anyone is free to use it: the code and instructions are on [GitHub](https://github.com/gcb2018/nabaztag-turbo). If you have a Nabaztag gathering dust, give it a try. I'd love to hear how it goes.
