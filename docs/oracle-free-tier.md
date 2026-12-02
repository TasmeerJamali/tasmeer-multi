# A free always-on server on Oracle Cloud

Oracle's Always Free tier includes an arm64 (Ampere) virtual machine that can run Tasmeer Multi's server at no
cost. At the time of writing (December 2026) its free allowance is 2 CPU cores and 12 GB of memory. Check Oracle's
current terms before you start; free offers change.

## 1. The account

1. Sign up at Oracle Cloud. The sign-up asks for a card to check you are a person; staying within Always Free
   costs nothing.
2. Upgrade the account to **Pay As You Go**. Oracle reclaims idle machines on free-only accounts; a Pay As You Go
   account keeps them, and Always Free resources stay free on it. Set a budget alert if you like.

## 2. The machine

1. Compute, Instances, **Create instance**.
2. Image: **Ubuntu 24.04**.
3. Shape: **VM.Standard.A1.Flex** with 2 OCPUs and 12 GB of memory.
4. Add your SSH public key.
5. Leave the networking as it is. Tasmeer Multi needs no open port: Tailscale connects outward. Keep only SSH.
6. Create. If Oracle says it is out of capacity, try another availability domain, or try again later.

## 3. Install and pair

Connect with `ssh ubuntu@<the machine's public address>`, then follow [the server guide](server.md):

1. the install line;
2. Tailscale on the machine and on your phone;
3. `tasmeer-multi-server setup` again;
4. pair your phone from the link it prints.

After that, everything (accounts, folders, chats) happens from the phone.
