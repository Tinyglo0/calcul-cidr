import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateCidr, parseIpv4, intToIp, toggleBitInIp } from '../src/network/cidr.js';

describe('Moteur CIDR IPv4', () => {
  it('calcule correctement /24 (192.168.1.42/24)', () => {
    const res = calculateCidr('192.168.1.42', 24);
    assert.equal(res.mask, '255.255.255.0');
    assert.equal(res.network, '192.168.1.0');
    assert.equal(res.firstHost, '192.168.1.1');
    assert.equal(res.lastHost, '192.168.1.254');
    assert.equal(res.broadcast, '192.168.1.255');
    assert.equal(res.totalAddresses, 256);
    assert.equal(res.usableHosts, 254);
    assert.equal(res.criticalOctetIndex, 3);
  });

  it('calcule correctement /25 (192.168.1.150/25)', () => {
    const res = calculateCidr('192.168.1.150', 25);
    assert.equal(res.mask, '255.255.255.128');
    assert.equal(res.network, '192.168.1.128');
    assert.equal(res.firstHost, '192.168.1.129');
    assert.equal(res.lastHost, '192.168.1.254');
    assert.equal(res.broadcast, '192.168.1.255');
    assert.equal(res.totalAddresses, 128);
    assert.equal(res.usableHosts, 126);
    assert.equal(res.subnetsInOctet.step, 128);
    assert.equal(res.subnetsInOctet.activeBlockIndex, 1);
  });

  it('calcule correctement /26 (192.168.1.140/26)', () => {
    const res = calculateCidr('192.168.1.140', 26);
    assert.equal(res.mask, '255.255.255.192');
    assert.equal(res.network, '192.168.1.128');
    assert.equal(res.firstHost, '192.168.1.129');
    assert.equal(res.lastHost, '192.168.1.190');
    assert.equal(res.broadcast, '192.168.1.191');
    assert.equal(res.totalAddresses, 64);
    assert.equal(res.usableHosts, 62);
    assert.equal(res.subnetsInOctet.step, 64);
    assert.equal(res.subnetsInOctet.totalBlocks, 4);
    assert.equal(res.subnetsInOctet.activeBlockIndex, 2);
  });

  it('calcule correctement /22 multi-octets (172.16.45.200/22)', () => {
    const res = calculateCidr('172.16.45.200', 22);
    assert.equal(res.mask, '255.255.252.0');
    assert.equal(res.network, '172.16.44.0');
    assert.equal(res.firstHost, '172.16.44.1');
    assert.equal(res.lastHost, '172.16.47.254');
    assert.equal(res.broadcast, '172.16.47.255');
    assert.equal(res.totalAddresses, 1024);
    assert.equal(res.usableHosts, 1022);
    assert.equal(res.criticalOctetIndex, 2);
  });

  it('gère les cas limites /8, /30, /31, /32 et /0', () => {
    const s8 = calculateCidr('10.0.0.1', 8);
    assert.equal(s8.mask, '255.0.0.0');
    assert.equal(s8.network, '10.0.0.0');
    assert.equal(s8.broadcast, '10.255.255.255');
    assert.equal(s8.usableHosts, 16777214);

    const s30 = calculateCidr('192.168.1.1', 30);
    assert.equal(s30.network, '192.168.1.0');
    assert.equal(s30.firstHost, '192.168.1.1');
    assert.equal(s30.lastHost, '192.168.1.2');
    assert.equal(s30.broadcast, '192.168.1.3');
    assert.equal(s30.usableHosts, 2);

    const s31 = calculateCidr('192.168.1.10', 31);
    assert.equal(s31.specialCase, 'slash31');
    assert.equal(s31.network, '192.168.1.10');
    assert.equal(s31.broadcast, '192.168.1.11');
    assert.equal(s31.firstHost, '192.168.1.10');
    assert.equal(s31.lastHost, '192.168.1.11');
    assert.equal(s31.usableHosts, 2);

    const s32 = calculateCidr('192.168.1.10', 32);
    assert.equal(s32.specialCase, 'slash32');
    assert.equal(s32.network, '192.168.1.10');
    assert.equal(s32.broadcast, '192.168.1.10');
    assert.equal(s32.firstHost, '192.168.1.10');
    assert.equal(s32.lastHost, '192.168.1.10');
    assert.equal(s32.usableHosts, 1);

    const s0 = calculateCidr('0.0.0.0', 0);
    assert.equal(s0.specialCase, 'slash0');
    assert.equal(s0.mask, '0.0.0.0');
    assert.equal(s0.network, '0.0.0.0');
    assert.equal(s0.broadcast, '255.255.255.255');
    assert.equal(s0.totalAddresses, 4294967296);
  });

  it('rejette les adresses IPv4 invalides', () => {
    for (const bad of ['999.1.1.1', '192.168.1', 'abc', '192.168.1.-1', '192.168.01.1', '']) {
      assert.equal(parseIpv4(bad).valid, false, `Devrait rejeter "${bad}"`);
    }
  });

  it('bascule un bit dans une adresse IPv4 sans signe', () => {
    const res = calculateCidr('192.168.1.0', 24);
    const flippedMsb = toggleBitInIp(res.ipInt, 0);
    assert.equal(intToIp(flippedMsb), '64.168.1.0');
    const flippedLsb = toggleBitInIp(res.ipInt, 31);
    assert.equal(intToIp(flippedLsb), '192.168.1.1');
  });
});
