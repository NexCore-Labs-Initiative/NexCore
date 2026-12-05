(function () {
  'use strict';

  var player = document.querySelector('[data-history-player]');
  if (!player) return;

  var videoId = player.getAttribute('data-youtube-id');
  var playButton = player.querySelector('[data-history-play]');
  var embedHost = player.querySelector('[data-history-embed]');
  var loadingMessage = player.querySelector('[data-history-loading]');
  var consentNote = document.querySelector('[data-history-consent-note]');
  var manageButton = document.querySelector('[data-history-manage-consent]');
  var errorNote = document.querySelector('[data-history-error]');
  var retryButton = document.querySelector('[data-history-retry]');
  var launchTimeout = 20000;
  var pendingPlay = false;
  var activeAttempt = null;

  function externalMediaAllowed() {
    if (!window.nexcoreConsent || typeof window.nexcoreConsent.get !== 'function') return false;
    var preferences = window.nexcoreConsent.get();
    return !!(preferences && preferences.external_media);
  }

  function setPlayerState(state) {
    player.setAttribute('data-player-state', state);
    player.classList.toggle('is-playing', state === 'ready');
    loadingMessage.hidden = state !== 'loading';
    playButton.hidden = state === 'loading' || state === 'ready';
    embedHost.inert = state !== 'ready';
  }

  function clearStartup(attempt) {
    window.clearTimeout(attempt.timer);
    if (attempt.apiScript) attempt.apiScript.remove();
    if (attempt.onApiReady && window.onYouTubeIframeAPIReady === attempt.onApiReady) {
      delete window.onYouTubeIframeAPIReady;
    }
  }

  function unloadVideo(state) {
    var attempt = activeAttempt;
    activeAttempt = null;
    if (attempt) {
      clearStartup(attempt);
      if (attempt.controller) attempt.controller.destroy();
    }
    embedHost.replaceChildren();
    setPlayerState(state);
  }

  function focusAfterDialog(target, dialog) {
    queueMicrotask(function () {
      if ((!dialog || dialog.getAttribute('aria-hidden') === 'true') && target.getClientRects().length) {
        target.focus();
      }
    });
  }

  function showFailure(moveFocus, dialog) {
    unloadVideo('unavailable');
    errorNote.hidden = false;
    if (moveFocus) focusAfterDialog(retryButton, dialog);
  }

  function loadVideo() {
    var focused = document.activeElement;
    var dialog = focused.closest('[aria-modal="true"]');
    var moveFocus = player.contains(focused) || consentNote.contains(focused) || errorNote.contains(focused) || !!dialog;
    if (activeAttempt) return;
    errorNote.hidden = true;

    if (!externalMediaAllowed()) {
      pendingPlay = true;
      consentNote.hidden = false;
      focusAfterDialog(manageButton, dialog);
      return;
    }

    pendingPlay = false;
    consentNote.hidden = true;
    if (!navigator.onLine) {
      showFailure(moveFocus, dialog);
      return;
    }

    var iframe = document.createElement('iframe');
    iframe.title = player.getAttribute('data-iframe-title');
    iframe.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(videoId) +
      '?autoplay=1&rel=0&enablejsapi=1&origin=' + encodeURIComponent(window.location.origin);
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allowFullscreen = true;

    var attempt = {};
    activeAttempt = attempt;
    setPlayerState('loading');
    embedHost.appendChild(iframe);
    if (moveFocus) focusAfterDialog(loadingMessage, dialog);

    function fail() {
      if (activeAttempt === attempt) showFailure(player.contains(document.activeElement), null);
    }

    function setupPlayer() {
      if (activeAttempt !== attempt) return;
      try {
        attempt.controller = new window.YT.Player(iframe, {
          events: {
            onReady: function () {
              if (activeAttempt !== attempt) return;
              var moveToFrame = document.activeElement === loadingMessage;
              clearStartup(attempt);
              setPlayerState('ready');
              if (moveToFrame) {
                player.scrollIntoView({ block: 'start', behavior: 'instant' });
                embedHost.focus({ preventScroll: true });
              }
            },
            onError: fail,
          },
        });
      } catch (error) {
        fail();
      }
    }

    attempt.timer = window.setTimeout(fail, launchTimeout);
    if (window.YT && window.YT.Player) {
      setupPlayer();
    } else {
      attempt.onApiReady = setupPlayer;
      window.onYouTubeIframeAPIReady = attempt.onApiReady;
      attempt.apiScript = document.createElement('script');
      attempt.apiScript.src = 'https://www.youtube.com/iframe_api';
      attempt.apiScript.addEventListener('error', fail, { once: true });
      document.head.appendChild(attempt.apiScript);
    }
  }

  playButton.addEventListener('click', loadVideo);
  retryButton.addEventListener('click', loadVideo);

  // Preserve native focus and scrolling for the skip link.
  document.querySelector('.skip-link').addEventListener('click', function (event) {
    event.stopImmediatePropagation();
  }, { capture: true });

  manageButton.addEventListener('click', function () {
    if (window.nexcoreConsent && typeof window.nexcoreConsent.open === 'function') {
      window.nexcoreConsent.open();
    }
  });

  window.addEventListener('offline', function () {
    if (activeAttempt && !loadingMessage.hidden) {
      showFailure(player.contains(document.activeElement), null);
    }
  });

  window.addEventListener('nexcore:consent', function (event) {
    var allowed = !!(event.detail && event.detail.external_media);
    if (!allowed) {
      var restorePlay = player.contains(document.activeElement) || errorNote.contains(document.activeElement);
      pendingPlay = false;
      errorNote.hidden = true;
      consentNote.hidden = false;
      unloadVideo('poster');
      if (restorePlay) playButton.focus();
      return;
    }
    if (pendingPlay) loadVideo();
    else consentNote.hidden = true;
  });

  setPlayerState('poster');

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/service-worker.js').catch(function (error) {
      console.warn('History offline setup could not start:', error);
    });
  }
})();
