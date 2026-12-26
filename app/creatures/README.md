# The ready creatures

`../src/creatures.json` holds the 331 creatures of the System Reference Document 5.2.1, the open part of the
2024 rules. The window offers them in a combat.

> This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC,
> available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0
> International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

What was changed: the stat blocks were brought into one plain form, and the introduction of legendary actions was
shortened to the same sentence for every creature. The window shows the attribution below every ready creature,
and it must stay there.

Only material of the SRD may go in. Creatures that are not in it, such as the Beholder, and data of sites like
5e.tools must not.

## Where it comes from

`build.py` makes the file from two copies of the SRD that were typed independently: the text and numbers of
[5e-bits/5e-database](https://github.com/5e-bits/5e-database) (its structure is under the MIT license), and
[open5e/open5e-api](https://github.com/open5e/open5e-api), which also has the initiative. It stops when they
differ or when hit points and saving throws do not follow from the rules. The few differences that were looked at
are listed in the script.

An `id` in the file is kept in saved combats, so it must not change.
