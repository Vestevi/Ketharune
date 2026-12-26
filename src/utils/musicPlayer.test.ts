import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatTrackTime,
  parseArtistAndTitle,
  stripAudioExtension,
  musicPlayer,
  EQ_PRESETS,
  SLEEP_TIMER_OPTIONS,
} from './musicPlayer.ts';
import { ambientAudio, AMBIENT_MP3_SOURCES, AMBIENT_PRESETS } from './ambientAudio.ts';
import { LOFI_HIP_HOP_PLAYLIST, LOFI_PLAYLIST_NAME } from '../data/lofiPlaylist.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_AUDIO = path.resolve(__dirname, '../../public/audio');

describe('Music Player & Bundled Audio Assets', () => {
  it('formats track timestamps and parses artist/title cleanly', () => {
    assert.equal(formatTrackTime(0), '0:00');
    assert.equal(formatTrackTime(65), '1:05');
    assert.equal(formatTrackTime(600), '10:00');
    assert.equal(stripAudioExtension('Chill_Beat_01.mp3'), 'Chill Beat 01');
    assert.deepEqual(parseArtistAndTitle('Nujabes - Feather.flac'), {
      artist: 'Nujabes',
      title: 'Feather',
    });
  });

  it('bundles all 3 ambient 10-minute MP3 files (cafe, rain, fireplace)', () => {
    for (const ch of ['cafe', 'rain', 'fireplace'] as const) {
      assert.equal(AMBIENT_MP3_SOURCES[ch], `/audio/ambient/${ch}.mp3`);
      const fp = path.join(PUBLIC_AUDIO, 'ambient', `${ch}.mp3`);
      assert.ok(fs.existsSync(fp), `Missing bundled ambient MP3: ${fp}`);
      assert.ok(fs.statSync(fp).size > 1_000_000, `Ambient MP3 ${ch}.mp3 looks too small`);
    }
  });

  it('bundles the single unified Lofi Hip Hop playlist with 50 playable MP3 tracks', () => {
    assert.equal(LOFI_PLAYLIST_NAME, 'Lofi Hip Hop');
    assert.equal(LOFI_HIP_HOP_PLAYLIST.length, 50);
    for (const tr of LOFI_HIP_HOP_PLAYLIST) {
      const rel = tr.src.replace(/^\/audio\//, '');
      const fp = path.join(PUBLIC_AUDIO, rel);
      assert.ok(fs.existsSync(fp), `Missing Lofi MP3: ${fp}`);
      assert.ok(fs.statSync(fp).size > 50_000, `Lofi MP3 too small: ${fp}`);
    }
  });

  it('supports favorites, custom playlists, up-next queue, seekBy, EQ presets, and sleep timer', () => {
    const sampleId = LOFI_HIP_HOP_PLAYLIST[0].id;
    const sampleId2 = LOFI_HIP_HOP_PLAYLIST[1].id;

    // Favorites
    if (musicPlayer.isFavorite(sampleId)) musicPlayer.toggleFavorite(sampleId);
    musicPlayer.toggleFavorite(sampleId);
    assert.equal(musicPlayer.isFavorite(sampleId), true);
    assert.ok(musicPlayer.getTracks('favorites').some((t) => t.id === sampleId));
    musicPlayer.toggleFavorite(sampleId);
    assert.equal(musicPlayer.isFavorite(sampleId), false);

    // Custom playlists CRUD
    const pl = musicPlayer.createPlaylist('Night Writing');
    assert.ok(pl);
    musicPlayer.addTrackToPlaylist(pl.id, sampleId);
    assert.equal(musicPlayer.getTracks(`pl:${pl.id}`).length, 1);
    musicPlayer.addTrackToPlaylist(pl.id, sampleId2);
    assert.equal(musicPlayer.getTracks(`pl:${pl.id}`).length, 2);
    musicPlayer.removeTrackFromPlaylist(pl.id, sampleId);
    assert.equal(musicPlayer.getTracks(`pl:${pl.id}`).length, 1);
    musicPlayer.deletePlaylist(pl.id);
    assert.ok(!musicPlayer.getState().customPlaylists.some((p) => p.id === pl.id));

    // Up-next queue
    musicPlayer.queueNext(sampleId);
    assert.equal(musicPlayer.getState().upNextIds[0], sampleId);
    musicPlayer.clearQueue();
    assert.equal(musicPlayer.getState().upNextIds.length, 0);

    // seekBy
    musicPlayer.seek(30);
    musicPlayer.seekBy(10);
    assert.equal(musicPlayer.getState().currentTime, 40);
    musicPlayer.seekBy(-15);
    assert.equal(musicPlayer.getState().currentTime, 25);
    musicPlayer.seek(0);

    // EQ presets & 5-band manual custom EQ
    assert.ok(EQ_PRESETS.length >= 7);
    musicPlayer.setEqPreset('warm');
    assert.equal(musicPlayer.getState().eqPreset, 'warm');
    musicPlayer.setEqBand(0, 5.5);
    assert.equal(musicPlayer.getState().eqPreset, 'custom');
    assert.equal(musicPlayer.getState().eqBands[0], 5.5);
    musicPlayer.setEqPreset('flat');
    assert.equal(musicPlayer.getState().eqPreset, 'flat');

    // A-B Loop & extended playback speeds
    musicPlayer.setLoopA(10);
    musicPlayer.setLoopB(25);
    assert.equal(musicPlayer.getState().loopA, 10);
    assert.equal(musicPlayer.getState().loopB, 25);
    musicPlayer.clearABLoop();
    assert.equal(musicPlayer.getState().loopA, null);
    musicPlayer.setPlaybackRate(0.5);
    assert.equal(musicPlayer.getState().playbackRate, 0.5);
    musicPlayer.setPlaybackRate(2);
    assert.equal(musicPlayer.getState().playbackRate, 2);
    musicPlayer.setPlaybackRate(1);

    // Sleep timer
    assert.ok(SLEEP_TIMER_OPTIONS.length >= 6);
    musicPlayer.setSleepTimer('track_end');
    assert.equal(musicPlayer.getState().sleepTimerMode, 'track_end');
    musicPlayer.setSleepTimer('off');
    assert.equal(musicPlayer.getState().sleepTimerMode, 'off');
  });

  it('supports ambient master volume and presets', () => {
    assert.ok(AMBIENT_PRESETS.length >= 4);
    ambientAudio.setMasterVolume(0.5);
    assert.equal(ambientAudio.getState().masterVolume, 0.5);
    ambientAudio.applyPreset('rainy-cafe');
    assert.ok(ambientAudio.getState().volumes.rain > 0);
    assert.ok(ambientAudio.getState().volumes.cafe > 0);
    ambientAudio.applyPreset('silence');
    assert.equal(ambientAudio.getState().volumes.rain, 0);
    assert.equal(ambientAudio.getState().volumes.cafe, 0);
    ambientAudio.setMasterVolume(0.7);
  });
});
