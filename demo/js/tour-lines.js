// Every line of the Fix A guided tour. Each one is pre-recorded as audio/tour/<id>.mp3 (see
// audio/tour/README.md), so the voice sounds the same, and human, in every browser and offline.
// text: the caption, word for word. say: how to pronounce it, only where that differs.
// Figures come from Bright, Chen & Zelek, MMSports '23 (arXiv 2309.01010), Tables 2–5.
// Frame-specific numbers aren't spoken; the tour shows them on screen next to these lines.
export const LINES = {
  needSource: { text: "First, play the pitch, turn on your camera or choose a video. Then press Play the guided tour again." },
  hook1: { text: "TV cameras film pitchers at 30 frames a second." },
  hook2: { text: "That's too slow for a throwing arm. It smears into a blur, and pose trackers lose it." },
  hook3: { text: "Fix A, from the University of Waterloo, trains the tracker to see through that blur. Here's how." },

  usingYours: { text: "I'll use the frame you froze." },
  watchPitch: { text: "Watch the pitch. I'll freeze it at the release." },
  gotRelease: { text: "There: the release. The arm moves faster than the camera can freeze it." },
  swing: { text: "Swing your arm as fast as you can. I'll freeze the moment it blurs." },
  watchVideo: { text: "Watch the video. I'll freeze the moment something moves fast." },
  scanning: { text: "One moment. I'm scanning your whole video for its fastest moment." },
  watchFastest: { text: "I found your video's fastest moment. Watch: I'll freeze it there." },
  gotFastest: { text: "There. Nothing in your video moves faster than this, so this is where the blur is worst." },
  gotIt: { text: "Got it. The frame is frozen." },
  gentle: { text: "Nothing moved very fast, so the blur will be small, but the steps are the same." },

  s1a: { text: "Step one: find what moved. This frame is compared with the one just before it." },
  s1b: { text: "Whatever changed glows amber. Whatever stayed still goes dark." },
  s1c: { text: "The paper does this with GMA, an optical flow network that also measures which way each pixel moved.",
         say: "The paper does this with G. M. A., an optical flow network that also measures which way each pixel moved." },

  s2a: { text: "Step two: rank the patches. The frame is cut into a 4 by 5 grid, 20 patches in all." },
  s2b: { text: "Each patch gets a motion score. The busiest one is marked number 1, with a ring around it." },
  s2c: { text: "Only the top few go on, because real blur only hits what moves fast. The background stays sharp." },
  s2d: { text: "The paper tried 1, 3, 5, 7 and 9 patches. Three worked best." },

  s3a: { text: "Step three: smear only those patches." },
  s3b: { text: "Each one is smeared along the direction it moved." },
  s3c: { text: "That's a convolution: each pixel becomes the average of its neighbors along the motion. The weights add up to one, so brightness stays the same." },
  s3d: { text: "Why smear along the motion? The paper compared options, where lower loss is better." },
  s3e: { text: "Blacking the patch out scored 2.12. An ordinary blur, 0.99. Blur along the motion, 0.55." },

  s4a: { text: "Step four: train on it. The joint positions from the sharp frame stay as the answers." },
  s4b: { text: "So the model learns where an arm is, even when the arm is a smear." },
  s4c: { text: "Under the chart, compare how sure today's pose model is of the arms: on the sharp frame, and on this training image." },
  s4struggles: { text: "Here it struggles, and that makes this a useful training example." },
  s4copes: { text: "Here it copes. The images it finds hard are the ones that teach it most." },
  s4noPerson: { text: "No person was found in this frame, so there's no skeleton to compare." },
  s4d: { text: "How much blur is right? Watch the chart as the filters stack up." },
  s4e: { text: "No blur scored 1.15. One filter, 0.68. Two filters, 0.55, the best." },
  s4f: { text: "Three or more did worse than no blur at all. Too much blur wipes out the detail the model needs." },
  s4g: { text: "Combined with slow-motion pitching clips from the web, Fix A cut the 2D pose error by 54 percent.",
         say: "Combined with slow-motion pitching clips from the web, Fix A cut the two-D pose error by 54 percent." },
  outro: { text: "Your turn. Move the slider, or press space to catch your own moment." },

  // The manual walk-through (Back / Next, the step buttons, arrow keys or a clicker): spoken when
  // the viewer changes step themselves, so a live demo with the camera is narrated too. These are
  // also the panel text for each step (filled in from here), so the words always match the voice.
  walk1: { text: "This frame is compared with the one just before it. Pixels that changed glow amber and pixels that stayed put go dark, so a moving arm lights up and the background disappears." },
  walk2: { text: "Next, the frame is cut into a 4×5 grid of 20 patches. Each patch gets a motion score: how much changed inside it. The patches are ranked and only the top few go on. Each arrow shows which way its patch moved.",
           say: "Next, the frame is cut into a 4 by 5 grid of 20 patches. Each patch gets a motion score: how much changed inside it. The patches are ranked and only the top few go on. Each arrow shows which way its patch moved." },
  walk3: { text: "Each chosen patch is smeared along its arrow, the way a slow shutter smears a moving arm. Everything else stays sharp, so the fake blur lands where real blur would, not over the whole picture." },
  walk4a: { text: "Images like the one on the right become training data. The joint labels come from the sharp frame, so the pose model learns where an arm is even when it's a smear." },
  walk4b: { text: "How much blur is enough? Move the slider in the card on the left: in the paper's Table 2, 2 filters gave the lowest pose loss, and 3 or more did worse than no blur at all." },

  // ---------- Fix B tour ----------
  // Figures come from Kim, Cho & Yoon, arXiv 2507.22438 (2025): Tables 1, 2 and 7, mAP on the
  // blurry test images of EHPT-XC. The catching lines (swing, gotIt, ...), s4c, s4struggles,
  // s4copes, s4noPerson and outro are shared with the Fix A tour.
  bHook1: { text: "Fix B, from KAIST in South Korea, attacks the same blur with a different kind of camera: an event camera.",
            say: "Fix B, from Kaiste in South Korea, attacks the same blur with a different kind of camera: an event camera." },
  bHook2: { text: "An ordinary camera opens its shutter, gathers light, then saves a picture. Anything that moves while the shutter is open smears." },
  bHook3: { text: "An event camera has no shutter and takes no pictures. Each pixel reports the instant its own brightness changes, within microseconds, so a fast arm never smears." },

  b1a: { text: "Step one: see what an event camera sees. Your webcam isn't one, so this page fakes one from the change between frames." },
  b1b: { text: "Red pixels got brighter. Blue pixels got darker. Anything that stayed still sends nothing, so the wall disappears." },

  b2a: { text: "Step two: work out how everything moved. The paper trains a network to read that straight from the events, for every pixel." },
  b2b: { text: "It takes the events from just before to just after the sharp photo, and measures how far each pixel had moved at ten moments in that window." },
  b2c: { text: "Here, the yellow arrows come from a simpler stand-in: block matching, only where events fired." },

  b3a: { text: "Step three: make the blur. The sharp photo is pushed along those arrows, once for each of the ten moments." },
  b3b: { text: "Averaging those copies with the original gives the smear a slow shutter would have made. Where a push leaves a hole, that copy is skipped." },
  b3c: { text: "Every pixel smears by its own motion: a fast hand a lot, a slow shoulder a little, the wall not at all." },
  b3d: { text: "Here's the key. The photo started sharp, so its joint labels still fit. Every fake blurry image comes already labeled." },

  b4a: { text: "Step four: learn from real blur, with no one labeling it." },
  b4b: { text: "Real blurry footage has no joint labels. Getting sharp and blurry shots of the same moment takes two cameras behind a beam splitter." },
  b4c: { text: "So first, a teacher trains on the fake blur. One part reads the events alone, one reads image and events together, and a third network merges their guesses." },
  b4d: { text: "The teacher then labels real blurry footage, and a student learns from those guesses. Poses the teacher isn't sure of are left out." },
  b4e: { text: "Then they check each other. Only joints both of them trust are kept, and the teacher, then the student, trains again." },
  b4f: { text: "Did it work? Watch the chart. A tracker trained only on sharp images scored 37.5 on real blurry footage." },
  b4g: { text: "The fake blur alone raised that to 40.4. Adding the student, 50.4. With the two checking each other, 51.6." },
  b4h: { text: "Trackers trained with hand labels on blurry images scored 54 to 59, so it closes most of the gap without a single blurry label." },
  b4i: { text: "After training, the student even works without the event camera: from images alone it scored 46, against 29 for the sharp-trained tracker." },

  // Fix B's manual walk-through: spoken when the viewer changes step, and the panel text for each step.
  walkB1: { text: "An event camera has no shutter and takes no pictures. Each pixel watches its own brightness and fires an event the instant it changes: red when it gets brighter, blue when it gets darker. Still things send nothing, so the outline of your moving arm lights up and the wall goes dark." },
  walkB2: { text: "The paper trains a network to read optical flow straight from the events: which way each pixel went, and how far. It takes the events from just before to just after the sharp photo and measures the motion at ten moments in that window, five before and five after." },
  walkB3a: { text: "The sharp photo is pushed along the motion to each of those moments, and the copies are averaged with the original. That's what a slow shutter does: it adds up the light while the arm moves. Every pixel smears by its own motion, and where a push leaves a hole, that copy is skipped." },
  walkB3b: { text: "The photo started sharp, so its joint labels still fit. Every fake blurry image comes already labeled." },
  walkB4a: { text: "Real blurry footage has no joint labels, and matching sharp and blurry shots of one moment take two cameras behind a beam splitter. So a teacher trains on the fake blur, reading the events alone and image plus events, with a third network merging the two. The teacher labels real blurry footage, a student learns from its confident guesses, then each scores the other's poses and only joints both trust are kept." },
  walkB4b: { text: "Did it work? The card beside the image shows the paper's Table 2: on real blurry footage, accuracy rose from 37.5 to 51.6, close to trackers trained with hand labels on blurry images (54.2 to 58.8)." },
};
// Which lines the manual walk-through speaks for each step.
export const WALK = { 1: ["walk1"], 2: ["walk2"], 3: ["walk3"], 4: ["walk4a", "walk4b"] };
export const WALK_B = { 1: ["walkB1"], 2: ["walkB2"], 3: ["walkB3a", "walkB3b"], 4: ["walkB4a", "walkB4b"] };
