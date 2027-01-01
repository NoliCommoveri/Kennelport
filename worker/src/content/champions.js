// Whether a title is a championship, of any registry, country, sport or level (the owner,
// 2027-01-01): what the Championship and Descended from a champion fields go by.
//
//   - anything written with CH: CH, GCHB, UCH, MACH, JCH, "RO CH", "CH PL", "INT CH";
//   - AKC's titles that go in front of a name, which are its championships (DC, FC, NAC,
//     HC and the rest), and the FCI's (C.I.B. and its kin).
//
// A show win (BIS, MBISS) isn't a title, and CGC, TKN and the like aren't championships.
const NAMED = new Set(('AFC CFC CGF CGN CGW CNC CSG CSGF CSGN CSGW CT CWC CWSG DC FC GDSC GAFC GFC HC NAC NAFC NAGDC NFC NGDC NOC '
  + 'PNAC POC RAFC RFC RGDSC RNC RWAFC RWFC TC WNC CJN CRCG CWGN FCB FCGD FCLP NBC NLPC NSPC NWGDC '
  + 'CIB CIE CIBT CIBJ CIBV CIEJ CIEV CHAMPION').split(' '));

export function isChampionship(title) {
  // Dots and dashes out ("C.I.B.-J" is CIBJ, "Int.Ch" is INTCH), and a repeat number
  // (GCHP2, MACH3).
  return String(title ?? '').toUpperCase().replace(/[.-]/g, '').split(/[\s/&]+/)
    .map((w) => w.replace(/(?<=[A-Z])\d{1,2}$/, '')).some((w) => NAMED.has(w) || /CH([BSGP]|EX)?$/.test(w));
}
