/* INKBOLT — platform / ads layer (CrazyGames, Poki, stand-in, plain build) */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};

  function Platform() {
    this.platform = root.__PLATFORM__ || 'none';
    this.ads = false;
    this.cg = null;
    this.poki = null;
    this._lastMidgame = 0;
    this._adActive = false;
    this.sdk = null;
  }

  Platform.prototype.init = function () {
    var p = this.platform;
    try {
      if (p === 'crazygames' && root.CrazyGames && root.CrazyGames.SDK) {
        this.cg = root.CrazyGames.SDK;
        this.ads = true;
        if (this.cg.game && this.cg.game.sdkGameLoadingStart) this.cg.game.sdkGameLoadingStart();
        if (this.cg.game) {
          if (this.cg.game.sdkGameLoadingStop) this.cg.game.sdkGameLoadingStop();
          if (this.cg.game.gameplayStart) this.cg.game.gameplayStart();
        }
      } else if (p === 'poki' && root.PokiSDK) {
        this.poki = root.PokiSDK;
        this.ads = true;
      }
    } catch (e) { this.ads = false; }
  };

  Platform.prototype.loaded = function () {
    if (this.cg && this.cg.game && this.cg.game.sdkGameLoadingStop) {
      try { this.cg.game.sdkGameLoadingStop(); } catch (e) {}
    }
  };

  Platform.prototype.start = function () {
    this._playing = true;
    if (this.cg && this.cg.game && this.cg.game.gameplayStart) {
      try { this.cg.game.gameplayStart(); } catch (e) {}
    }
  };

  Platform.prototype.stop = function () {
    this._playing = false;
    if (this.cg && this.cg.game && this.cg.game.gameplayStop) {
      try { this.cg.game.gameplayStop(); } catch (e) {}
    }
  };

  Platform.prototype.happy = function () {
    if (this.cg && this.cg.game && this.cg.game.happytime) {
      try { this.cg.game.happytime(); } catch (e) {}
    }
  };

  Platform.prototype._ad = function (kind, timeoutMs) {
    var self = this;
    if (kind === 'midgame' && performance.now() - this._lastMidgame < 180000) return Promise.resolve('skipped');
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; resolve('timeout'); } }, timeoutMs);
      function finish(result) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (kind === 'midgame') self._lastMidgame = performance.now();
        resolve(result);
      }
      if (self.cg && self.cg.ad) {
        try {
          self.cg.ad.requestAd(kind === 'rewarded' ? 'rewarded' : 'midgame', {
            adStarted: function () { self._adActive = true; },
            adFinished: function () { self._adActive = false; finish('ok'); },
            adError: function () { self._adActive = false; finish('error'); }
          });
        } catch (e) { finish('error'); }
      } else if (self.poki) {
        try {
          var pr = kind === 'rewarded' ? self.poki.rewardedBreak() : self.poki.commercialBreak();
          if (pr && pr.then) pr.then(function () { finish('ok'); }).catch(function () { finish('error'); });
          else finish('ok');
        } catch (e) { finish('error'); }
      } else if (root.__STANDIN_ADS__) {
        setTimeout(function () { finish('ok'); }, 900);
      } else {
        finish('unavailable');
      }
    });
  };

  Platform.prototype.midgame = function () {
    if (!this.ads) return Promise.resolve('unavailable');
    return this._ad('midgame', 45000);
  };

  Platform.prototype.rewarded = function () {
    if (!this.ads) {
      if (root.__STANDIN_ADS__) return this._ad('rewarded', 60000);
      return Promise.resolve('unavailable');
    }
    return this._ad('rewarded', 60000);
  };

  NS.game.Platform = Platform;
})(typeof window !== 'undefined' ? window : globalThis);
