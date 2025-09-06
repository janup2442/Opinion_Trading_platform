/**
 * A simple logger to print the current status of an event for debugging purposes.
 * @param {Event} event - The Mongoose Event document.
 * @param {string} context - A string describing the context of the log (e.g., "Before Matching", "After House Execution").
 */
export const logEventStatus = (event, context = 'General') => {
  if (!event) {
    console.log('--- [DEBUG LOG] ---');
    console.log(`Context: ${context}`);
    console.log('Event data not available.');
    console.log('--------------------');
    return;
  }

  console.log('--- [DEBUG LOG] ---');
  console.log(`Context: ${context}`);
  console.log(`Event: "${event.title}" (ID: ${event._id})`);
  console.log('--------------------');
  console.log(`  - Total Amount Collected: ₹${event.totalAmountCollected?.toFixed(2)}`);
  console.log(`  - YES Price: ₹${event.yesPrice?.toFixed(2)}`);
  console.log(`  - NO Price: ₹${event.noPrice?.toFixed(2)}`);
  console.log(`  - Total YES Shares: ${event.totalYesShares}`);
  console.log(`  - Total NO Shares: ${event.totalNoShares}`);
  console.log('--------------------');
};
