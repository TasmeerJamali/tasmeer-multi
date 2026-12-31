// The demo (mock.js: half a megabyte of made-up chats for the gallery and the tests) is loaded only when the address asks for it with
// ?demo=<state>. Before Dec 22, 2026 the app and the phone read it at every start to do nothing with it. It has to run before the scripts
// after it, so it is written into the page in this place.
if (new URLSearchParams(location.search).has('demo')) for (const f of ['projects.js', 'jam.js', 'place.js', 'talk.js', 'mock.js']) document.write('<script src="demo/' + f + '"></' + 'script>'); // mock.js last: it starts the demo
