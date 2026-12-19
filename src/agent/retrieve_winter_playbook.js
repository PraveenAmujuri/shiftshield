/**
 * Retrieves relevant bundled cold-wave safety playbooks offline.
 */

const TOPIC_TO_ID = {
  clothing: 'PB-CW-001',
  wet_clothing: 'PB-CW-002',
  shelter: 'PB-CW-003',
  symptoms: 'PB-CW-004',
  visibility: 'PB-CW-005',
  ventilation: 'PB-CW-006',
  overdue: 'PB-CW-007',
};

/**
 * Retrieves matching playbooks from the provided bundled playbook array.
 * @param {object} params
 * @param {string[]} params.topics
 * @param {Array<object>} params.playbooks
 * @returns {Array<object>}
 */
export function retrieve_winter_playbook({ topics, playbooks }) {
  if (!Array.isArray(playbooks) || playbooks.length === 0) {
    throw new Error('retrieve_winter_playbook: bundled playbooks array is required.');
  }
  if (!Array.isArray(topics) || topics.length === 0) {
    return [playbooks[0]];
  }

  const wantedIds = new Set();
  for (const topic of topics) {
    if (typeof topic !== 'string') continue;
    const key = topic.trim().toLowerCase();
    if (TOPIC_TO_ID[key]) {
      wantedIds.add(TOPIC_TO_ID[key]);
    } else if (key.startsWith('pb-')) {
      wantedIds.add(topic.trim().toUpperCase());
    }
  }

  const matches = playbooks.filter((pb) => wantedIds.has(pb.playbookId));
  return matches.length > 0 ? matches : [playbooks[0]];
}
