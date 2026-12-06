/**
 * Moteur de calcul IPv4 / CIDR (calculs strictement non signés 32 bits >>> 0).
 */

export const IPV4_PATTERN_STRING =
  '^((25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)\\.){3}(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)$';

export const IPV4_REGEX = new RegExp(IPV4_PATTERN_STRING);

const BIT_WEIGHTS = [128, 64, 32, 16, 8, 4, 2, 1];

/**
 * Analyse une chaîne IPv4 (ex. "192.168.1.42").
 */
export function parseIpv4(str) {
  if (typeof str !== 'string') {
    return { valid: false, octets: null, ipInt: null, error: 'Adresse IP manquante.' };
  }
  const trimmed = str.trim();
  if (!IPV4_REGEX.test(trimmed)) {
    return {
      valid: false,
      octets: null,
      ipInt: null,
      error: 'Entrez une adresse IPv4 valide (4 nombres de 0 à 255 séparés par des points).'
    };
  }
  const octets = trimmed.split('.').map((part) => Number(part));
  const ipInt =
    (((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0);
  return { valid: true, octets, ipInt, error: null };
}

/**
 * Convertit un entier 32 bits non signé en tableau de 4 octets.
 */
export function intToOctets(n) {
  const u = n >>> 0;
  return [(u >>> 24) & 255, (u >>> 16) & 255, (u >>> 8) & 255, u & 255];
}

/**
 * Convertit un entier 32 bits non signé en notation décimale pointée.
 */
export function intToIp(n) {
  return intToOctets(n).join('.');
}

/**
 * Convertit un entier 32 bits en chaîne binaire groupée par octets et tableau de 32 bits (0|1).
 */
export function intToBinary32(n) {
  const u = n >>> 0;
  const bits = new Array(32);
  for (let i = 0; i < 32; i++) {
    bits[i] = (u >>> (31 - i)) & 1;
  }
  const grouped = [
    bits.slice(0, 8).join(''),
    bits.slice(8, 16).join(''),
    bits.slice(16, 24).join(''),
    bits.slice(24, 32).join('')
  ].join('.');
  return {
    raw: bits.join(''),
    grouped,
    bits
  };
}

/**
 * Bascule un bit donné (0 = MSB, 31 = LSB) dans un entier IPv4 32 bits.
 */
export function toggleBitInIp(ipInt, bitIndex) {
  if (bitIndex < 0 || bitIndex > 31) return ipInt >>> 0;
  const mask = (1 << (31 - bitIndex)) >>> 0;
  return ((ipInt >>> 0) ^ mask) >>> 0;
}

/**
 * Détermine la portée pédagogique de l'adresse IPv4.
 */
function classifyIpScope(octets) {
  const [a, b] = octets;
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) {
    return 'Réseau privé (RFC 1918)';
  }
  if (a === 127) {
    return 'Boucle locale (Loopback)';
  }
  if (a === 169 && b === 254) {
    return 'Link-Local (APIPA)';
  }
  if (a >= 224 && a <= 239) {
    return 'Multicast';
  }
  return 'Adresse publique';
}

/**
 * Formate la somme des puissances de 2 actives dans un octet (ex: "128 + 32 = 160").
 */
function formatOctetPowersSum(octetValue) {
  const active = [];
  for (let i = 0; i < 8; i++) {
    if ((octetValue & BIT_WEIGHTS[i]) !== 0) {
      active.push(BIT_WEIGHTS[i]);
    }
  }
  if (active.length === 0) return '0';
  if (active.length === 1) return `${active[0]}`;
  return `${active.join(' + ')} = ${octetValue}`;
}

/**
 * Calcule toutes les grandeurs CIDR et la décomposition pédagogique en français.
 */
export function calculateCidr(ipStr, cidrInput) {
  const parsed = parseIpv4(ipStr);
  if (!parsed.valid) {
    throw new Error(parsed.error);
  }

  const cidr = Number(cidrInput);
  if (!Number.isInteger(cidr) || cidr < 0 || cidr > 32) {
    throw new Error('Le préfixe CIDR doit être un entier compris entre 0 et 32.');
  }

  const ipInt = parsed.ipInt;
  const maskInt = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;

  let firstHostInt;
  let lastHostInt;
  let specialCase = null;
  let specialNote = null;

  const hostBitsCount = 32 - cidr;
  const totalAddresses = 2 ** hostBitsCount;
  let usableHosts;

  if (cidr === 32) {
    firstHostInt = networkInt;
    lastHostInt = networkInt;
    usableHosts = 1;
    specialCase = 'slash32';
    specialNote =
      'Cas particulier /32 : aucun bit hôte (2⁰ = 1 adresse). Il désigne une machine unique (route hôte).';
  } else if (cidr === 31) {
    firstHostInt = networkInt;
    lastHostInt = broadcastInt;
    usableHosts = 2;
    specialCase = 'slash31';
    specialNote =
      'Cas particulier /31 (RFC 3021) : utilisé pour les liaisons point-à-point entre deux routeurs, les 2 adresses sont utilisables.';
  } else {
    firstHostInt = (networkInt + 1) >>> 0;
    lastHostInt = (broadcastInt - 1) >>> 0;
    usableHosts = totalAddresses - 2;
    if (cidr === 0) {
      specialCase = 'slash0';
      specialNote =
        'Cas particulier /0 : représente tout l’espace IPv4 (route par défaut 0.0.0.0/0).';
    }
  }

  const ipBin = intToBinary32(ipInt);
  const maskBin = intToBinary32(maskInt);
  const netBin = intToBinary32(networkInt);
  const bcastBin = intToBinary32(broadcastInt);
  const firstBin = intToBinary32(firstHostInt);
  const lastBin = intToBinary32(lastHostInt);

  const mask = intToIp(maskInt);
  const wildcard = intToIp(wildcardInt);
  const network = intToIp(networkInt);
  const broadcast = intToIp(broadcastInt);
  const firstHost = intToIp(firstHostInt);
  const lastHost = intToIp(lastHostInt);

  const netOctets = intToOctets(networkInt);
  const bcastOctets = intToOctets(broadcastInt);
  const maskOctets = intToOctets(maskInt);

  // Octet critique où se situe la coupure CIDR (octet 3 = 4e octet pour /24..32)
  const criticalOctetIndex = cidr === 32 ? 3 : Math.min(3, Math.floor(cidr / 8));
  const bitsInCriticalOctet = cidr === 32 ? 8 : cidr - criticalOctetIndex * 8;
  const step = 2 ** (8 - bitsInCriticalOctet); // Taille du bloc dans l'octet critique (256 pour /24, 128 pour /25, 64 pour /26...)
  const totalBlocksInOctet = 256 / step;
  const ipCriticalValue = parsed.octets[criticalOctetIndex];
  const activeBlockIndex = Math.floor(ipCriticalValue / step);

  // Fenêtre de blocs pour la visualisation 3D (max 8 blocs affichés autour du bloc actif)
  const maxVisibleBlocks = 8;
  let windowStart = 0;
  let windowCount = totalBlocksInOctet;
  if (totalBlocksInOctet > maxVisibleBlocks) {
    windowCount = maxVisibleBlocks;
    windowStart = Math.max(
      0,
      Math.min(totalBlocksInOctet - maxVisibleBlocks, activeBlockIndex - Math.floor(maxVisibleBlocks / 2))
    );
  }

  const blocks = [];
  for (let i = 0; i < windowCount; i++) {
    const idx = windowStart + i;
    const startVal = idx * step;
    const endVal = startVal + step - 1;
    blocks.push({
      index: idx,
      startVal,
      endVal,
      label: `${startVal}–${endVal}`,
      isActive: idx === activeBlockIndex
    });
  }

  const subnetsInOctet = {
    octetIndex: criticalOctetIndex,
    octetNumber: criticalOctetIndex + 1,
    bitsInOctet: bitsInCriticalOctet,
    step,
    totalBlocks: totalBlocksInOctet,
    activeBlockIndex,
    isWindowed: totalBlocksInOctet > maxVisibleBlocks,
    blocks
  };

  // Décomposition pédagogique en 5 étapes
  const critLabel = `octet n°${criticalOctetIndex + 1}`;
  const ipCritBin = ipBin.bits.slice(criticalOctetIndex * 8, criticalOctetIndex * 8 + 8).join('');
  const maskCritBin = maskBin.bits.slice(criticalOctetIndex * 8, criticalOctetIndex * 8 + 8).join('');
  const netCritBin = netBin.bits.slice(criticalOctetIndex * 8, criticalOctetIndex * 8 + 8).join('');
  const bcastCritBin = bcastBin.bits.slice(criticalOctetIndex * 8, criticalOctetIndex * 8 + 8).join('');

  const netCritSum = formatOctetPowersSum(netOctets[criticalOctetIndex]);
  const bcastCritSum = formatOctetPowersSum(bcastOctets[criticalOctetIndex]);

  const decomposition = {
    binary: {
      title: '1. Écriture en binaire et coupure /' + cidr,
      summary: `On écrit l'adresse IP et le masque sur 32 bits. Le préfixe /${cidr} fixe les ${cidr} premiers bits (partie Réseau, en bleu) et laisse ${hostBitsCount} bit${hostBitsCount > 1 ? 's' : ''} libre${hostBitsCount > 1 ? 's' : ''} (partie Hôte, en orange).`,
      details: [
        `IP binaire : ${ipBin.grouped}`,
        `Masque /${cidr} : ${maskBin.grouped} (${mask})`,
        `Coupure dans l'${critLabel} : ${bitsInCriticalOctet} bit(s) réseau | ${8 - bitsInCriticalOctet} bit(s) hôte`
      ]
    },
    network: {
      title: '2. Calcul de l’adresse réseau',
      summary: `On garde les ${cidr} bits réseau tels quels et on met tous les ${hostBitsCount} bits hôtes à 0 (équivalent à IP ET Masque).`,
      details: [
        `Dans l'${critLabel} : IP (${ipCritBin}) ET Masque (${maskCritBin}) = ${netCritBin}`,
        `Conversion décimale (${critLabel}) : ${netCritSum}`,
        `Adresse réseau : ${network} (premier multiple de ${step} inférieur ou égal à ${ipCriticalValue})`
      ]
    },
    broadcast: {
      title: '3. Calcul de l’adresse de diffusion (broadcast)',
      summary: `On garde la partie réseau et on met tous les ${hostBitsCount} bits hôtes à 1 : c'est la plus grande adresse du bloc.`,
      details: [
        `Dans l'${critLabel} : bits réseau conservés + bits hôtes à 1 → ${bcastCritBin}`,
        `Conversion décimale (${critLabel}) : ${bcastCritSum}`,
        `Adresse de diffusion : ${broadcast}`
      ]
    },
    hosts: {
      title: '4. Première et dernière adresses utilisables',
      summary:
        specialCase === 'slash32'
          ? 'Avec /32, il n’y a qu’une seule adresse (aucune plage d’hôtes distincte).'
          : specialCase === 'slash31'
            ? 'Avec /31 (RFC 3021), les 2 adresses du bloc sont utilisables directement pour un lien point-à-point.'
            : 'Les machines du réseau prennent toutes les adresses strictement comprises entre l’adresse réseau et la diffusion.',
      details:
        specialCase === 'slash32'
          ? [`Unique adresse : ${network}`]
          : specialCase === 'slash31'
            ? [`1ère adresse : ${firstHost}`, `2ème adresse : ${lastHost}`]
            : [
                `1ère adresse = Réseau + 1 = ${network} + 1 → ${firstHost}`,
                `Dernière adresse = Diffusion − 1 = ${broadcast} − 1 → ${lastHost}`,
                `Le bit le plus à droite vaut 1 pour la 1ère, et 0 (avec tous les autres bits hôtes à 1) pour la dernière.`
              ]
    },
    capacity: {
      title: '5. Nombre total d’adresses et d’hôtes utilisables',
      summary: `Avec h = ${hostBitsCount} bit${hostBitsCount > 1 ? 's' : ''} dans la partie hôte, on peut former 2^${hostBitsCount} = ${totalAddresses.toLocaleString('fr-FR')} combinaisons.`,
      details: [
        `Taille totale du bloc : 2^${hostBitsCount} = ${totalAddresses.toLocaleString('fr-FR')} adresses`,
        specialCase === 'slash32'
          ? 'Hôtes utilisables : 1 (adresse hôte unique)'
          : specialCase === 'slash31'
            ? 'Hôtes utilisables : 2 (RFC 3021, pas d’adresse réseau/diffusion réservée)'
            : `Adresses utilisables : ${totalAddresses.toLocaleString('fr-FR')} − 2 = ${usableHosts.toLocaleString('fr-FR')} (on retire l'adresse réseau et la diffusion)`,
        `Pas du sous-réseau dans l'${critLabel} : ${step} (${totalBlocksInOctet} bloc${totalBlocksInOctet > 1 ? 's' : ''} de ${step} dans cet octet)`
      ]
    }
  };

  return {
    ip: parsed.octets.join('.'),
    cidr,
    octets: parsed.octets,
    ipInt,
    maskInt,
    wildcardInt,
    networkInt,
    broadcastInt,
    firstHostInt,
    lastHostInt,
    mask,
    wildcard,
    network,
    broadcast,
    firstHost,
    lastHost,
    netOctets,
    bcastOctets,
    maskOctets,
    ipBits: ipBin.bits,
    maskBits: maskBin.bits,
    networkBits: netBin.bits,
    broadcastBits: bcastBin.bits,
    firstHostBits: firstBin.bits,
    lastHostBits: lastBin.bits,
    ipGroupedBin: ipBin.grouped,
    maskGroupedBin: maskBin.grouped,
    networkGroupedBin: netBin.grouped,
    broadcastGroupedBin: bcastBin.grouped,
    networkBitsCount: cidr,
    hostBitsCount,
    totalAddresses,
    usableHosts,
    specialCase,
    specialNote,
    ipScope: classifyIpScope(parsed.octets),
    criticalOctetIndex,
    subnetsInOctet,
    decomposition
  };
}
