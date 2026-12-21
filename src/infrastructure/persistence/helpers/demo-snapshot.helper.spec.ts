import { DemoSnapshotHelper } from './demo-snapshot.helper';
import { FixtureHelper } from './fixture.helper';

const directory = new URL('../../fixtures/', import.meta.url);

it('refuses to attach recorded outcomes to an edited transcript', async () => {
  const { meetings } = await FixtureHelper.load(directory);
  meetings[0].turns[0].text = 'Changed meeting content';
  await expect(DemoSnapshotHelper.load(directory, meetings)).rejects.toThrow(
    'Demo transcript mismatch',
  );
});
