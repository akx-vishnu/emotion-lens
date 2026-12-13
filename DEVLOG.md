# Emotion Lens devlog

## 2026-12-13
**Built:** a browser tool that scores English text for seven emotions, sentence by sentence, with CSV batch analysis. The model (quantized Emotion English DistilRoBERTa) runs in a web worker through Transformers.js, so there is no server and no API key.

**Why this project:** a rebuild of my IBM course final project. The original was a Flask app that could not run as published: the imports pointed at a package folder that did not exist, and the Watson NLP endpoint it called timed out from outside the course lab.

**Idea scores:** none. It was a requested rebuild of an existing project, not picked from research.

**Key decision:** run the model in the visitor's browser instead of hosting it. A server would have needed memory or a paid inference API; a static site costs nothing and the text never leaves the device. The trade-off is an 83 MB download on first use.

**Hard bug:** the first automated check on the redesigned live site logged a stylesheet served as text/plain while the new deploy was switching over. A second run on the finished deploy was clean.

**lesson:** check that an external endpoint is publicly reachable before building a project on it.

**Tests:** 13.

**Screenshots:** marketing\slide-*.png, docs\*.png
