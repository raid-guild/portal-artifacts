// The same copies are read on site and filed on the clipboard.
export const walker17Log = [
  '04:17 · Wind east',
  'Woke before the wind. The port leg is still set hard and the glass won’t lift. Shut the fuel off. The ticking went on for a while.',
  'Blood-red flowers in the lee of the white ridge. The chart calls this ground barren. I promised my daughter a flower. Drew her three before the sand came in.',
  'If anyone finds this, look in the lee, out of the wind.',
  '— Ana Vale',
] as const;

export const walker17Reverse = 'Two stacks, one set behind the other. Look for the second when you turn off the crossing bearing. I left a pressure strip under the yard gauge.';
export const siroccoIntakeReading = 'LEVEL HIGH / FLOW 0.00';

export const fieldEvidence = {
  ridge: '9 Frost · First bloom, four days after the pumps stopped. Sand red to the depth of a thumb. The greenhouse crew left a tray here marked C6-41. The wind has emptied it.',
  pump: '04:13   DISCHARGE   0.00   /   RETURN   2.41\n04:17   RETURN   2.41\n\nC6-41 return line. We pulled the drive belt yesterday. I can still hear the gauge. Check the stake at Black Hollow.',
  hollow: 'The birds came back this morning. None of them landed. We moved the stake twice. Both times the sand turned black by dawn. The tag on the pipe says C6-41. See the boundary sheet in the survey archive.',
  archive: 'Settlement grid 06. Keep the red perimeter on the C6-41 master sheet. It runs from the greenhouse to the return line at Six.\n\nOn the copy they sent us, the seal is in exactly the same place. The line is gone. The bearing to the greenhouse is still legible.',
  oasis: `SIROCCO INTAKE · C6-41\n\n04:13   Intake closed. Reservoir dry. Return line sealed.   — Venn\n04:17   ${siroccoIntakeReading}. The basin reached the upper mark. Return seal intact.\n\nI put a fresh pencil mark on the glass. The other needle never moved.`,
  greenhouse: 'C6-41 · Day 41. The substrate is holding water. We haven’t irrigated in eleven days. I think we’ve done it.\n\nThe next flat goes out with the Walker. Delivery docket is at the service relay.',
  relay: 'C6-41 · AMENDED ROUTE\nCancel agricultural delivery. Transfer to Lab 7 via the watchtower. Hold at the far marker until the gate signals clear.\n\nDispatched at 04:10. Crew line left blank.',
  watchtower: 'C6-41 · NIGHT WATCH\nKeep both floodlights on the inner yard. Leave the outer lock in place when you go.\n\nASSETS TO REMAIN ON SITE\n\nNext watch assembles at Lab 7. Use the front steps. The hangar door stays locked from the outside.',
  lab: 'C6-41 · TRANSFER ORDER\n\nDr. Mara Venn, Agricultural Trials\nDay 41 · Twelve stable generations. Retention beyond forecast.\n\nTyrell Weapons Development assumes custody of C6-41, the survey chassis, and all remaining trial stock. Agricultural deliveries are suspended.\n\nA line in pencil at the bottom: We agreed to grow a forest.',
} as const;
